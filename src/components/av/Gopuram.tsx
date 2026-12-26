/** A drawn gopuram, for the temples without a photograph yet. */
export function Gopuram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle className="nmap__sun" cx="32" cy="25" r="17" />
      <g className="nmap__tower">
        <path d="M31 6h2v5h-2zM26 8h1.6v4H26zM36.400 8H38v4h-1.600z" />
        <path d="M24 12h16l1.500 6h-19zM21.500 20h21l1.500 7H20zM19 29h26l1.600 8H17.400z" />
        <path d="M16 39h32v17H37V47a5 5 0 0 0-10 0v9H16z" />
      </g>
      <path className="nmap__lamp" d="M32 46c2.200 2.600 2.600 4 2.600 5.200a2.600 2.600 0 0 1-5.200 0c0-1.200.4-2.600 2.600-5.200z" />
      <path className="nmap__ground" d="M6 56h52v8H6z" />
    </svg>
  );
}
