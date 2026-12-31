import {
  Briefcase,
  CalendarClock,
  Camera,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  FolderTree,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  MessageSquare,
  Navigation,
  PlusCircle,
  Settings,
  UserCircle,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';

export const ADMIN_NAV_GROUPS = [
  {
    label: 'Administration',
    items: [
      { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
      { to: '/admin/customers', label: 'Customers', icon: Users },
      { to: '/admin/technicians', label: 'Technicians', icon: Wrench },
      { to: '/admin/requests', label: 'Service Requests', icon: ClipboardList },
      { to: '/admin/recovery', label: 'Service Recovery', icon: LifeBuoy },
    ],
  },
  {
    label: 'Operations & Proof',
    items: [
      { to: '/admin/categories', label: 'Service Categories', icon: FolderTree },
      { to: '/admin/templates', label: 'Service Templates', icon: Layers },
      { to: '/admin/evidence-review', label: 'Evidence Review', icon: Camera },
      { to: '/admin/reports', label: 'Service Reports', icon: FileText },
    ],
  },
  {
    label: 'Business',
    items: [
      { to: '/admin/payments', label: 'Payments', icon: CreditCard },
      { to: '/admin/feedback', label: 'Feedback', icon: MessageSquare },
    ],
  },
  {
    label: 'Access Management',
    items: [
      { to: '/admin/users', label: 'User Management', icon: UserCog },
      { to: '/admin/settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const TECHNICIAN_NAV_GROUPS = [
  {
    label: 'Field Workspace',
    items: [
      { to: '/technician', label: 'My Jobs', icon: Briefcase, end: true },
      { to: '/technician/schedule', label: "Today's Schedule", icon: CalendarClock },
      { to: '/technician/active-service', label: 'Active Service', icon: ClipboardCheck },
      { to: '/technician/checklists', label: 'My Checklists', icon: ListChecks },
      { to: '/technician/evidence', label: 'Evidence Collection', icon: Camera },
      { to: '/technician/reports', label: 'My Reports', icon: FileText },
      { to: '/technician/feedback', label: 'My Feedback', icon: MessageSquare },
      { to: '/technician/profile', label: 'Profile', icon: UserCircle },
    ],
  },
];

export const CUSTOMER_NAV_GROUPS = [
  {
    label: 'Customer Portal',
    items: [
      { to: '/customer', label: 'Customer Dashboard', icon: LayoutDashboard, end: true },
      { to: '/customer/request-service', label: 'Request a Service', icon: PlusCircle },
      { to: '/customer/requests', label: 'My Service Requests', icon: ClipboardList },
      { to: '/customer/track', label: 'Track Service', icon: Navigation },
      { to: '/customer/reports', label: 'My Service Reports', icon: FileText },
      { to: '/customer/payments', label: 'Payments and Invoices', icon: CreditCard },
      { to: '/customer/feedback', label: 'Feedback', icon: MessageSquare },
      { to: '/customer/help', label: 'Service Help', icon: LifeBuoy },
      { to: '/customer/profile', label: 'My Profile', icon: UserCircle },
    ],
  },
];

export function getHomePathForRole(role) {
  if (role === 'admin') return '/admin';
  if (role === 'technician') return '/technician';
  if (role === 'customer') return '/customer';
  return '/login';
}

export const ROUTE_TITLES = {
  '/admin': 'Admin Overview',
  '/admin/customers': 'Customers',
  '/admin/technicians': 'Technicians',
  '/admin/requests': 'Service Requests',
  '/admin/recovery': 'Service Recovery',
  '/admin/categories': 'Service Categories',
  '/admin/templates': 'Service Templates',
  '/admin/evidence-review': 'Evidence Review',
  '/admin/reports': 'Service Reports',
  '/admin/payments': 'Payments',
  '/admin/feedback': 'Customer Feedback',
  '/admin/users': 'User Management',
  '/admin/settings': 'Settings',
  '/technician': 'My Jobs',
  '/technician/schedule': "Today's Schedule",
  '/technician/active-service': 'Active Service',
  '/technician/checklists': 'My Checklists',
  '/technician/evidence': 'Evidence Collection',
  '/technician/reports': 'My Reports',
  '/technician/feedback': 'My Feedback',
  '/technician/profile': 'Profile',
  '/customer': 'Customer Dashboard',
  '/customer/request-service': 'Request a Service',
  '/customer/requests': 'My Service Requests',
  '/customer/track': 'Track Service',
  '/customer/reports': 'My Service Reports',
  '/customer/payments': 'Payments and Invoices',
  '/customer/feedback': 'Feedback',
  '/customer/help': 'Service Help',
  '/customer/profile': 'My Profile',
};
