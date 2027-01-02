const baseProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

export function LogoMark({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="4.5" y="3" width="15" height="18" rx="3" stroke="currentColor" strokeWidth="2" />
      <path d="M8.5 3v18" stroke="currentColor" strokeWidth="2" opacity="0.4" />
      <circle cx="14.3" cy="9.8" r="2.1" fill="currentColor" />
      <path
        d="M10.8 16.7c.5-2 1.8-3 3.5-3s3 1 3.5 3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SparkIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M12 2.8c.7 4.9 2.6 6.8 7.5 7.5-4.9.7-6.8 2.6-7.5 7.5-.7-4.9-2.6-6.8-7.5-7.5 4.9-.7 6.8-2.6 7.5-7.5Z"
        fill="currentColor"
      />
      <path d="M19 15.2c.3 2 1.1 2.8 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.2 2.7-1 3-3Z" fill="currentColor" opacity="0.7" />
    </svg>
  );
}

export function ArrowRightIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M4.5 12h15M13.5 6l6 6-6 6" />
    </svg>
  );
}

export function ArrowUpRightIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

export function LinkIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M10.2 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5" />
      <path d="M13.8 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5" />
    </svg>
  );
}

export function AlertIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.2M12 16.3v.2" />
    </svg>
  );
}

export function SpinnerIcon({ className = '' }) {
  return (
    <svg className={`animate-spin ${className}`} viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.4" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function UsersIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.2 19.5c.4-3.3 2.6-5.3 5.8-5.3s5.4 2 5.8 5.3" />
      <path d="M15.8 5.2a3.1 3.1 0 0 1 0 5.9M17.4 14.6c2 .6 3.2 2.3 3.5 4.9" />
    </svg>
  );
}

export function MailIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <rect x="3" y="5.5" width="18" height="13" rx="3" />
      <path d="m4.5 8 6.4 4.6a2 2 0 0 0 2.2 0L19.5 8" />
    </svg>
  );
}

export function PhoneIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M7.2 3.8 9.5 8 7.7 9.9a14.4 14.4 0 0 0 6.4 6.4l1.9-1.8 4.2 2.3-.6 2.7a1.6 1.6 0 0 1-1.8 1.2C10 19.8 4.2 14 3.3 5.8a1.6 1.6 0 0 1 1.2-1.8l2.7-.2Z" />
    </svg>
  );
}

export function DownloadIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M12 3.5v11M7.8 10.5 12 14.7l4.2-4.2M4 16.5v1.8A2.2 2.2 0 0 0 6.2 20.5h11.6a2.2 2.2 0 0 0 2.2-2.2v-1.8" />
    </svg>
  );
}

export function FileSpreadsheetIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8L14 3.5Z" />
      <path d="M14 3.5V8h4.5M8.5 11.5h7M8.5 15h7M11.8 10v7.5" />
    </svg>
  );
}

export function CopyIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5" />
      <path d="M15.5 8.5V6.8a2.3 2.3 0 0 0-2.3-2.3H6.8a2.3 2.3 0 0 0-2.3 2.3v6.4a2.3 2.3 0 0 0 2.3 2.3h1.7" />
    </svg>
  );
}

export function CheckIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps} strokeWidth="2.2">
      <path d="m5 12.5 4.4 4.4L19 7.2" />
    </svg>
  );
}

export function InboxIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M4 13.5 6.3 5.8A2 2 0 0 1 8.2 4.4h7.6a2 2 0 0 1 1.9 1.4L20 13.5v3.7a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 17.2v-3.7Z" />
      <path d="M4 13.5h4.3l1.2 2.3h5l1.2-2.3H20" />
    </svg>
  );
}

export function ChevronDownIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="m6 9.5 6 6 6-6" />
    </svg>
  );
}

export function ChevronLeftIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="m14.5 6-6 6 6 6" />
    </svg>
  );
}

export function ChevronRightIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="m9.5 6 6 6-6 6" />
    </svg>
  );
}

export function LockIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.6" />
      <path d="M8.2 10.5V7.8a3.8 3.8 0 0 1 7.6 0v2.7" />
    </svg>
  );
}

export function SunIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4" />
    </svg>
  );
}

export function MoonIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="M20.2 14.2A8.6 8.6 0 0 1 9.8 3.8a8.6 8.6 0 1 0 10.4 10.4Z" />
    </svg>
  );
}

export function XIcon({ className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" {...baseProps}>
      <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
    </svg>
  );
}
