import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="state state--page">
      <Compass size={36} aria-hidden />
      <h1>Page not found</h1>
      <p>The page you are looking for does not exist or may have moved.</p>
      <Link className="btn btn--primary" to="/dashboard">
        Go to dashboard
      </Link>
    </div>
  );
}
