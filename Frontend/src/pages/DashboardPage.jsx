import { Link, useOutletContext } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Cloud,
  Database,
  Palette,
  Radio,
  RefreshCw,
  Shield,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
  LoadingState,
} from '../components/ui';
import { API_BASE_URL } from '../lib/api';

function StatusBadge({ configured, state }) {
  if (state === 'connected') {
    return (
      <Badge variant="success" dot>
        Connected
      </Badge>
    );
  }
  if (state === 'connecting') {
    return (
      <Badge variant="info" dot>
        Connecting
      </Badge>
    );
  }
  if (configured) {
    return (
      <Badge variant="primary" dot>
        Configured
      </Badge>
    );
  }
  return (
    <Badge variant="warning" dot>
      Env Pending
    </Badge>
  );
}

const FOUNDATION_MODULES = [
  {
    name: 'Authentication & RBAC',
    description: 'JWT middleware scaffold ready for technician & manager login in Phase 2.',
    status: 'Scaffolded',
  },
  {
    name: 'Service Jobs & Equipment',
    description: 'AC, washing machine, refrigerator, and electrical service workflow models.',
    status: 'Planned',
  },
  {
    name: 'Evidence Capture & Upload',
    description: 'Multer memory filter + Cloudinary SDK ready for photos, voice notes, and readings.',
    status: 'Scaffolded',
  },
  {
    name: 'AI Verification & Reports',
    description: 'Evidence extraction, contradiction detection, and structured report generation.',
    status: 'Planned',
  },
];

export function DashboardPage() {
  const { health } = useOutletContext();
  const { data, error, isLoading, refetch } = health;

  const db = data?.dependencies?.database;
  const cloudinary = data?.dependencies?.cloudinary;
  const auth = data?.dependencies?.auth;
  const socket = data?.dependencies?.socket;

  return (
    <div className="page-container space-y-6">
      {/* Intro Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="primary" className="mb-2">
            Phase 1 Foundation
          </Badge>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            ProofLoop Workspace
          </h2>
          <p className="mt-1 text-sm text-ink-secondary max-w-2xl">
            Evidence-first field task copilot architecture is initialized. Verify live backend
            connectivity below and inspect the Minimal White &amp; Green design system.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={refetch}
            isLoading={isLoading}
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Status
          </Button>
          <Link to="/design-system">
            <Button
              size="sm"
              leftIcon={<Palette className="h-3.5 w-3.5" />}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              View Design System
            </Button>
          </Link>
        </div>
      </div>

      {/* Live Backend Health Section */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary dark:text-primary-accent" aria-hidden="true" />
              Live API Health Check
            </CardTitle>
            <CardDescription>
              Real-time status fetched from <code className="text-xs font-mono">{API_BASE_URL}/health</code>
            </CardDescription>
          </div>
          {data && (
            <Badge variant="success" dot>
              v{data.version} · {data.environment}
            </Badge>
          )}
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <LoadingState message="Checking ProofLoop API health..." className="py-8" />
          ) : error ? (
            <ErrorState
              title="Backend API is unreachable"
              message={`${error.message}. Start the Express server with "npm run dev:server" and refresh.`}
              onRetry={refetch}
              retryLabel="Retry Connection"
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-control border border-line bg-canvas p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Database className="h-3.5 w-3.5" aria-hidden="true" />
                    MongoDB Atlas
                  </span>
                  <StatusBadge configured={db?.configured} state={db?.state} />
                </div>
                <p className="text-sm font-semibold text-ink capitalize">
                  {db?.state || 'Unknown'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {db?.configured
                    ? db?.name || 'Connection URI configured'
                    : 'Set MONGODB_URI in Backend/.env'}
                </p>
              </div>

              <div className="rounded-control border border-line bg-canvas p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                    Cloudinary
                  </span>
                  <StatusBadge configured={cloudinary?.configured} />
                </div>
                <p className="text-sm font-semibold text-ink">
                  {cloudinary?.configured ? 'Ready' : 'Not Configured'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {cloudinary?.configured
                    ? 'Media storage credentials loaded'
                    : 'Add CLOUDINARY_* keys in Backend/.env'}
                </p>
              </div>

              <div className="rounded-control border border-line bg-canvas p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    JWT Auth
                  </span>
                  <StatusBadge configured={auth?.configured} />
                </div>
                <p className="text-sm font-semibold text-ink">
                  {auth?.configured ? 'Secret Loaded' : 'Not Configured'}
                </p>
                <p className="text-xs text-ink-secondary">
                  {auth?.configured
                    ? 'Token signing middleware ready'
                    : 'Set JWT_SECRET in Backend/.env'}
                </p>
              </div>

              <div className="rounded-control border border-line bg-canvas p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                    Socket.IO
                  </span>
                  <Badge variant={socket?.initialized ? 'success' : 'neutral'} dot>
                    {socket?.initialized ? 'Active' : 'Idle'}
                  </Badge>
                </div>
                <p className="text-sm font-semibold text-ink">
                  {socket?.connectedClients ?? 0} Connected
                </p>
                <p className="text-xs text-ink-secondary">
                  Uptime: {data?.uptimeSeconds ?? 0}s
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Architecture Roadmap */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FOUNDATION_MODULES.map((mod) => (
          <Card key={mod.name}>
            <CardContent className="flex items-start justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">{mod.name}</h3>
                <p className="text-sm text-ink-secondary">{mod.description}</p>
              </div>
              <Badge variant={mod.status === 'Scaffolded' ? 'primary' : 'neutral'}>
                {mod.status}
              </Badge>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
