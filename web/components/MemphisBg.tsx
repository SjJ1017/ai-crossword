// Purely decorative Memphis-style scattered shapes behind the app.
export default function MemphisBg() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="absolute inset-0 memphis-dots opacity-[0.06]" />
      <svg className="absolute -left-10 top-24 h-40 w-40 rotate-12" viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="46" fill="none" stroke="#ff4f9a" strokeWidth="8" strokeDasharray="14 10" />
      </svg>
      <svg className="absolute right-6 top-10 h-24 w-24" viewBox="0 0 100 100">
        <polygon points="50,5 95,90 5,90" fill="#22d3ee" stroke="#0d0d0d" strokeWidth="5" />
      </svg>
      <svg className="absolute right-24 bottom-16 h-28 w-52" viewBox="0 0 200 100">
        <path d="M0,50 Q25,10 50,50 T100,50 T150,50 T200,50" fill="none" stroke="#8b5cf6" strokeWidth="7" />
      </svg>
      <svg className="absolute left-10 bottom-10 h-20 w-20 -rotate-6" viewBox="0 0 100 100">
        <rect x="15" y="15" width="70" height="70" fill="#ffd23f" stroke="#0d0d0d" strokeWidth="5" />
      </svg>
      <svg className="absolute left-1/2 top-4 h-16 w-16" viewBox="0 0 100 100">
        <path d="M10,80 L50,20 L90,80" fill="none" stroke="#3ddc97" strokeWidth="8" />
      </svg>
    </div>
  );
}
