import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button, EmptyState } from '../components/ui';

export function ModulePlaceholderPage({ title, description, icon }) {
  return (
    <div className="page-container">
      <EmptyState
        icon={icon}
        title={title}
        description={description}
        className="py-16"
        action={
          <Link to="/">
            <Button variant="outline" size="sm" leftIcon={<ArrowLeft className="h-3.5 w-3.5" />}>
              Back to Overview
            </Button>
          </Link>
        }
      />
    </div>
  );
}
