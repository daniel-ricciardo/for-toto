// netlify/functions/playlist.js
exports.handler = async (event, context) => {
    // Handle CORS preflight
    if (event.httpMethod === 'OPTIONS') {
      return {
        statusCode: 200,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Allow-Methods': 'POST, OPTIONS'
        },
        body: ''
      };
    }
  
    // Only allow POST requests
    if (event.httpMethod !== 'POST') {
      return {
        statusCode: 405,
        body: JSON.stringify({ error: 'Method not allowed' })
      };
    }
  
    try {
      const { answers = {}, email = "" } = JSON.parse(event.body);
  
      // 1) Ask the LLM for songs (if HF is configured)
      const llm = await hfGenerateSongs(answers).catch(() => null);
  
      // 2) Get Spotify access token
      const token = await spotifyAccessToken();
      const market = process.env.SPOTIFY_MARKET || "IN";
      const ids = [];
      const picked = [];
  
      // 3) Map LLM songs to Spotify track IDs
      if (llm?.songs?.length) {
        for (const s of llm.songs.slice(0, 10)) {
          const id = await spotifyFindTrackByTitleArtist(token, s.title, s.artist, market);
          if (id && !ids.includes(id)) {
            ids.push(id);
            picked.push({ ...s, id });
          }
          if (ids.length >= 10) break;
        }
      }
  
      // 4) Backfill if needed
      while (ids.length < 10) {
        const q = backfillQuery(llm, ids.length);
        const id = await spotifyFindTrackFiltered(token, q, market);
        if (id && !ids.includes(id)) ids.push(id);
        else break;
      }
  
      // 5) Create playlist
      const title = (llm ? "LLM" : "Heuristic") + " • " + playlistTitleFromLLM(llm);
      const desc = playlistDescFromLLM(llm);
      const url = await spotifyCreatePlaylistWithTracks(token, title, desc, ids);
  
      return {
        statusCode: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Allow-Methods': 'POST, OPTIONS'
        },
        body: JSON.stringify({
          ok: true,
          playlist: url,
          source: llm ? "llm" : "heuristic",
          from_llm: llm,
          chosen: picked,
          ids
        })
      };
  
    } catch (error) {
      console.error('Playlist creation error:', error);
      return {
        statusCode: 500,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        },
        body: JSON.stringify({
          error: 'Failed to create playlist',
          detail: error.message
        })
      };
    }
  };
  
  // ========== LLM ==========================
  function buildChatMessages(a) {
    const get = (k) => (a[k] || "").toString();
    const system = `You are a music curator. Pick EXACTLY FIVE EXISTING songs (title + primary artist) that fit the user's answers.
  
  Rules:
  - If the user names a favorite artist in 'comfort' or elsewhere, include AT LEAST ONE ORIGINAL song by that artist if it fits.
  - Prefer originals over covers/remixes/karaoke/sped-up.
  - Return ONLY JSON, no markdown, strictly in this schema format:
  {
    "mood": "1-3 words",
    "energy": "low|medium|high",
    "language": "hi|en|mixed",
    "songs": [
      { "title": "...", "artist": "...", "reason": "(1 short line)" },
      { "title": "...", "artist": "...", "reason": "..." },
      { "title": "...", "artist": "...", "reason": "..." }
    ]
  }`;
    const user = `Answers:
  - favorite vibe: ${get("vibe")}
  - week: ${get("week")}
  - comfort: ${get("comfort")}
  - energy: ${get("energy")}
  - era: ${get("era")}
  - language: ${get("language")}
  - notes: ${get("notes")}`;
    return [{ role: "system", content: system }, { role: "user", content: user }];
  }
  
  async function hfGenerateSongs(answers) {
    if (!process.env.HF_TOKEN || !process.env.HF_MODEL) {
      throw new Error("HF not configured");
    }
  
    const messages = buildChatMessages(answers);
    const response = await fetch("https://router.huggingface.co/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.HF_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.HF_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: 500,
      })
    });
  
    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content || "";
    const json = tryParseJSON(content);
    
    if (!json?.songs) throw new Error("LLM: invalid JSON");
    
    json.songs = json.songs
      .map((s) => ({
        title: String(s.title || "").trim(),
        artist: String(s.artist || "").trim(),
        reason: s.reason ? String(s.reason) : undefined
      }))
      .filter((s) => s.title && s.artist);
      
    return json;
  }
  
  // ========== Spotify ======================
  async function spotifyAccessToken() {
    const body = new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: process.env.SPOTIFY_REFRESH_TOKEN
    });
  
    const response = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "Authorization": `Basic ${Buffer.from(process.env.SPOTIFY_CLIENT_ID + ":" + process.env.SPOTIFY_CLIENT_SECRET).toString('base64')}`
      },
      body
    });
  
    const data = await response.json();
    if (!data.access_token) throw new Error("spotify: no access token");
    return data.access_token;
  }
  
  async function spotifyFindTrackByTitleArtist(token, title, artist, market) {
    const artistId = await spotifyFindArtistId(token, artist).catch(() => null);
    const queries = [
      `track:"${title}" artist:"${artist}"`,
      `"${title}" "${artist}"`,
      `track:${title} artist:${artist}`,
      `${title} ${artist}`
    ];
  
    for (const q of queries) {
      const id = await spotifyFindTrackFiltered(token, q, market, artist, artistId);
      if (id) return id;
    }
    return null;
  }
  
  function norm(s) {
    return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  
  async function spotifyFindArtistId(token, name) {
    const url = new URL("https://api.spotify.com/v1/search");
    url.searchParams.set("type", "artist");
    url.searchParams.set("limit", "10");
    url.searchParams.set("q", `artist:"${name}"`);
  
    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` }
    });
  
    const data = await response.json();
    const items = data?.artists?.items || [];
    const exact = items.find((a) => norm(a.name) === norm(name));
    return exact?.id || items[0]?.id || null;
  }
  
  async function spotifyFindTrackFiltered(token, q, market, artistName, artistId) {
    const url = new URL("https://api.spotify.com/v1/search");
    url.searchParams.set("type", "track");
    url.searchParams.set("limit", "10");
    url.searchParams.set("q", q);
    url.searchParams.set("market", market);
  
    const response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` }
    });
  
    if (!response.ok) return null;
  
    const data = await response.json();
    const items = data?.tracks?.items || [];
  
    let best = items.find((t) => artistName && t.artists?.some((a) => norm(a.name) === norm(artistName)));
    if (!best && artistId) best = items.find((t) => t.artists?.some((a) => a.id === artistId));
    
    return (best || items[0])?.id || null;
  }
  
  async function spotifyCreatePlaylistWithTracks(token, name, description, trackIds) {
    const create = await fetch(`https://api.spotify.com/v1/users/${process.env.SPOTIFY_USER_ID}/playlists`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ name, description, public: true })
    });
  
    const playlist = await create.json();
    if (!playlist?.id) throw new Error("spotify: failed to create playlist");
  
    if (trackIds.length) {
      const uris = trackIds.map(id => `spotify:track:${id}`);
      await fetch(`https://api.spotify.com/v1/playlists/${playlist.id}/tracks`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ uris })
      });
    }
  
    return playlist.external_urls?.spotify || `https://open.spotify.com/playlist/${playlist.id}`;
  }
  
  // ========== Helper functions ==========
  function playlistTitleFromLLM(llm) {
    const mood = (llm?.mood || "Tiny Mix").replace(/\b\w/g, (s) => s.toUpperCase());
    return `Curated Mix For You • ${mood}`;
  }
  
  function playlistDescFromLLM(llm) {
    const bits = [];
    if (llm?.energy) bits.push(`energy: ${llm.energy}`);
    if (llm?.language) bits.push(`lang: ${llm.language}`);
    return `LLM-curated from your quiz • ${bits.join(" • ")}`;
  }
  
  function backfillQuery(llm, n) {
    const mood = llm?.mood || "romantic";
    const energy = llm?.energy || "medium";
    const lang = llm?.language === "hi" ? "bollywood" : llm?.language === "en" ? "english" : "";
    return `${energy} ${mood} ${lang}`.trim();
  }
  
  function tryParseJSON(t) {
    try {
      const txt = String(t || "").trim().replace(/^```.*\n|\n```$/g, "");
      return JSON.parse(txt);
    } catch {
      return null;
    }
  }