const paths = {
  arrow: 'M6 18 18 6M6 6h12v12',
  close: 'M5 5l14 14M19 5 5 19',
  back: 'm15 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  down: 'm5 9 7 7 7-7',
  send: 'M12 20V4m-7 7 7-7 7 7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 5v2',
  play: 'M6 4v16l13-8Z',
  pause: 'M8 5v14m8-14v14',
  copy: 'M9 9h11v12H9zM5 15H3V3h11v2',
  check: 'm4 12 5 5L20 6',
  plus: 'M4 12h16M12 4v16',
  calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18m-14 5h2m4 0h2',
  code: 'm7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  ai: 'M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Z',
  mobile: 'M4 3h16v18H4zM4 8h16M10 17h4',
  cube: 'M2.5 7 12 2l9.5 5v10L12 22l-9.5-5zM3 7l9 5 9-5M12 12v10',
  data: 'M3 5h18v5H3zM3 14h18v5H3zM6 7.5h2m-2 9h2',
  quality: 'M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6zM8 12l3 3 5-6',
  mail: 'M2 5h20v14H2zM3 6l9 7 9-7',
}

export default function DockIcon({
  name,
  size = 18,
}: {
  name: keyof typeof paths
  size?: number
}) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
