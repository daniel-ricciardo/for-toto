import { HeroSection } from './components/HeroSection';
import { WishesForm } from './components/WishesForm';
import { Footer } from './components/Footer';
import { Toaster } from './components/ui/sonner';

export default function App() {
  return (
    <div className="min-h-screen">
      <HeroSection />
      <WishesForm />
      <Footer />
      <Toaster />
    </div>
  );
}
