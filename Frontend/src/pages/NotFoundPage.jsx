import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button, EmptyState } from '../components/ui';

export function NotFoundPage() {
  return (
    <div className="page-container">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The requested route does not exist in this ProofLoop workspace."
        className="py-16"
        action={
          <Link to="/">
            <Button size="sm">Return to Overview</Button>
          </Link>
        }
      />
    </div>
  );
}
