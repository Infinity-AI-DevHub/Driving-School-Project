import Image from 'next/image';

export function SchoolLogo({ className }: { className: string }) {
  // The adjacent school name labels the brand links and headings.
  return <span className={`school-logo ${className}`}>
    <Image src="/brand/ruwansiri-logo.webp?v=since-1950" width={123} height={192} alt="" unoptimized />
  </span>;
}
