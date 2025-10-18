import { useState } from 'react';
import { motion } from 'motion/react';
import { Card } from './ui/card';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';
import { Label } from './ui/label';
import { Send, Sparkles } from 'lucide-react';
import { toast } from 'sonner@2.0.3';

export function WishesForm() {
  const [formData, setFormData] = useState({
    name: 'Akshita Rai',
    email: '',
    // answers expected by the backend:
    vibe: '',
    week: '',
    comfort: '', // favorite artist or comfort artist
    energy: 'medium',
    era: '',
    language: 'en',
    notes: '',   // free-form notes; previously "wish"
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { email, ...answers } = formData;
  
      const res = await fetch('/api/playlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers, email }),
      });
  
      console.log('Response status:', res.status);
      console.log('Response headers:', res.headers);
      
      // Check if response has content before trying to parse JSON
      const text = await res.text();
      console.log('Raw response:', text);
      
      if (!text) {
        throw new Error('Empty response from server');
      }
      
      const data = JSON.parse(text);
      console.log('Parsed data:', data);
  
      if (!res.ok || !data?.ok) {
        toast.error('Could not create playlist', {
          description: data?.detail || data?.error || 'Unknown error',
        });
      } else {
        const url = data?.playlist;
        toast.success('Playlist created!', { description: url || 'Opening in Spotify...', duration: 3000 });
        
        if (url) {
          setTimeout(() => {
            window.open(url, '_blank', 'noopener,noreferrer');
          }, 1000); // Small delay to let user see the success message
        }
      }
    } catch (err: any) {
      console.error('Full error:', err);
      toast.error('Request failed', { description: String(err) });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="py-20 px-4 bg-gradient-to-b from-pink-200 via-purple-200 to-pink-300">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ duration: 0.6 }}
        className="max-w-2xl mx-auto"
      >
        <div className="text-center mb-8">
          <motion.div
            animate={{ rotate: [0, 10, -10, 0] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="inline-block"
          >
            <Sparkles className="w-12 h-12 text-white mx-auto mb-4" />
          </motion.div>
          <h2 className="text-white mb-2 font-bold text-xl">Let Me Curate a Spotify Playlist for you BBG✨</h2>
          <p className="text-white font-semibold text-xl">Whats the vibins todays??</p>
        </div>

        <Card className="p-8 border-4 border-white shadow-2xl bg-white/95 backdrop-blur-sm">
          <form onSubmit={handleSubmit} className="space-y-6">

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="vibe" className="text-pink-700">Favorite vibe</Label>
                <Input
                  id="vibe"
                  type="text"
                  placeholder=""
                  value={formData.vibe}
                  onChange={(e) => setFormData({ ...formData, vibe: e.target.value })}
                  className="border-pink-300 focus:border-pink-500 focus:ring-pink-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="week" className="text-pink-700">How was your week?</Label>
                <Input
                  id="week"
                  type="text"
                  placeholder=""
                  value={formData.week}
                  onChange={(e) => setFormData({ ...formData, week: e.target.value })}
                  className="border-pink-300 focus:border-pink-500 focus:ring-pink-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="comfort" className="text-pink-700">Comfort/favorite artist</Label>
                <Input
                  id="comfort"
                  type="text"
                  placeholder=""
                  value={formData.comfort}
                  onChange={(e) => setFormData({ ...formData, comfort: e.target.value })}
                  className="border-pink-300 focus:border-pink-500 focus:ring-pink-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="energy" className="text-pink-700">Energy</Label>
                <select
                  id="energy"
                  value={formData.energy}
                  onChange={(e) => setFormData({ ...formData, energy: e.target.value })}
                  className="w-full rounded-md border border-pink-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-pink-500"
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="era" className="text-pink-700">Era</Label>
                <Input
                  id="era"
                  type="text"
                  placeholder=""
                  value={formData.era}
                  onChange={(e) => setFormData({ ...formData, era: e.target.value })}
                  className="border-pink-300 focus:border-pink-500 focus:ring-pink-500"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="language" className="text-pink-700">Language</Label>
                <select
                  id="language"
                  value={formData.language}
                  onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                  className="w-full rounded-md border border-pink-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-pink-500"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes" className="text-pink-700">Do you want to add anything else?</Label>
              <Textarea
                id="notes"
                placeholder=""
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={6}
                className="border-pink-300 focus:border-pink-500 focus:ring-pink-500 resize-none"
              />
            </div>

            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                type="submit"
                disabled={loading}
                className="w-full bg-gradient-to-r from-pink-500 to-purple-500 hover:from-pink-600 hover:to-purple-600 text-white shadow-lg"
              >
                <Send className="w-4 h-4 mr-2" />
                {loading ? 'Creating…' : 'Create Playlist'}
              </Button>
            </motion.div>
          </form>
        </Card>
      </motion.div>
    </div>
  );
}