import { Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
export default function DemoBanner() {
  return (
    <aside className="demo" role="note">
      <span>Demo only</span>
      <a href="tel:112">
        <Phone size={14} /> In an emergency, call <b>112</b>
      </a>
      <Link to="/privacy">Privacy policy</Link>
    </aside>
  );
}
