export function PlayIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path d="M5.2 3.4 16.4 10 5.2 16.6V3.4Z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <rect x="4.6" y="3.4" width="3.8" height="13.2" fill="currentColor" />
      <rect x="11.6" y="3.4" width="3.8" height="13.2" fill="currentColor" />
    </svg>
  );
}

export function StepIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path d="M3.8 4 12 10l-8.2 6V4Z" fill="currentColor" />
      <rect x="13.5" y="4" width="2.7" height="12" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="m4.4 4.4 11.2 11.2M15.6 4.4 4.4 15.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ListIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3.5 5.2h13M3.5 10h13M3.5 14.8h13"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ArrowUpRightIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon icon--small">
      <path
        d="M6 14 14 6M7.4 6H14v6.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon icon--small">
      <path
        d="m10 2.8 2.1 4.4 4.9.7-3.5 3.5.8 4.9L10 13.9l-4.3 2.4.8-4.9L3 7.9l4.9-.7L10 2.8Z"
        fill={filled ? 'currentColor' : 'none'}
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ChevronRightIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="m7.5 4.5 5.5 5.5-5.5 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SparkIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M10 2.4 11.7 8l5.6 2-5.6 2-1.7 5.6L8.3 12 2.7 10l5.6-2L10 2.4Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function BriefcaseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3.2 7.2h13.6v8.6H3.2V7.2Zm4.2 0V4.8h5.2v2.4M3.2 10.4c2.2 1 4.5 1.5 6.8 1.5s4.6-.5 6.8-1.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CartridgeIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M4 3.6h12v11.2l-2.4 1.6H6.4L4 14.8V3.6Zm2.4 0v5.2h7.2V3.6M7 12h6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ConsoleIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <rect x="2.8" y="6.2" width="14.4" height="8.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="6.8" cy="10.3" r="1.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12.2 9.2h3M13.7 7.7v3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M6.2 4.2h7.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.65" />
    </svg>
  );
}

export function PriceTagIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3 3.5h6.7l7.2 7.2-6.2 6.2L3.5 9.7V3.5Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="6.6" cy="6.8" r="1.15" fill="currentColor" />
    </svg>
  );
}

export function MegaphoneIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3.2 8.2v3.4l9.8 4V4.2l-9.8 4Zm9.8-1.2 3.4-1.6v8.8L13 12.6M5.2 11.6l1 4.1h2.2l-.9-3.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon icon--small">
      <path
        d="m4 10.4 3.7 3.7L16 5.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function XMarkIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon icon--small">
      <path
        d="m5 5 10 10M15 5 5 15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function TradeIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M3.2 10h13.6M10 3c2.2 2 3.2 4.4 3.2 7S12.2 15 10 17M10 3c-2.2 2-3.2 4.4-3.2 7s1 5 3.2 7"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path d="M5.6 6.3c1.3.5 2.8.8 4.4.8s3.1-.3 4.4-.8M5.6 13.7c1.3-.5 2.8-.8 4.4-.8s3.1.3 4.4.8" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function FactoryIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3 16.5V7l4.2 2.4V7l4.2 2.4V4.5h3.1v12H3Zm11.5 0h2.7V8.2h-2.7M5.8 11.5h1.8M9.5 11.5h1.8M13.2 11.5h1.5M6 14.3h2M10 14.3h2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BoxIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path
        d="M3.2 6.2 10 2.9l6.8 3.3v7.6L10 17.1l-6.8-3.3V6.2Zm0 0L10 9.5l6.8-3.3M10 9.5v7.6M6.7 4.5l6.8 3.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function HelpIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7.7 7.4c.2-1.3 1.1-2.1 2.4-2.1 1.4 0 2.4.8 2.4 2 0 1-.6 1.6-1.6 2.2-.8.5-1.1.9-1.1 1.8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="10" cy="14.3" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function TeamIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <circle cx="7.2" cy="7" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="13" cy="8.2" r="1.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M3.4 16c.3-2.7 1.8-4.2 3.8-4.2s3.5 1.5 3.8 4.2M11 16c.1-1.8 1-3 2.3-3 1.4 0 2.3 1.2 2.5 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function JoinIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <rect x="2.6" y="6.6" width="11" height="8.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M5.4 10.7h4.2M7.5 8.6v4.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M15.2 4.2v5.2M12.6 6.8h5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BankIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <path d="M2.8 7.1 10 3.2l7.2 3.9H2.8Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path
        d="M4.4 8.3v6.4M8 8.3v6.4M12 8.3v6.4M15.6 8.3v6.4M3.2 15.3h13.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PortIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="icon">
      <rect x="2.4" y="6.2" width="5.5" height="7.6" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="12.1" y="6.2" width="5.5" height="7.6" rx="1.2" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M8.5 10h3M10.4 8.6 11.8 10l-1.4 1.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
