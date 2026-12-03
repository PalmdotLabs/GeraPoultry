import Image from 'next/image';

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`relative inline-block shrink-0 overflow-hidden rounded-xl bg-[#f0f0ec] ${compact ? 'size-10' : 'aspect-2/1 w-28 sm:w-36'}`}
    >
      <Image
        className={`absolute h-auto max-w-none ${compact ? '-top-[103%] -left-[66%] w-[325%] [clip-path:inset(0_51.2%_0_0)]' : '-top-[104.84%] -left-[37.1%] w-[169.35%]'}`}
        src="/branding/gera-g-eggs-packaging.png"
        alt={compact ? '' : 'Gera-G Eggs'}
        width={420}
        height={420}
        unoptimized
      />
    </span>
  );
}
