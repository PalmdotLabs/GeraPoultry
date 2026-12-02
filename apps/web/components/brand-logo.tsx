import Image from 'next/image';

export function BrandLogo() {
  return (
    <span className="relative inline-block aspect-2/1 w-28 shrink-0 overflow-hidden rounded-lg bg-[#f0f0ec] sm:w-36">
      <Image
        className="absolute -top-[104.84%] -left-[37.1%] h-auto w-[169.35%] max-w-none"
        src="/branding/gera-g-eggs-packaging.png"
        alt="Gera-G Eggs"
        width={420}
        height={420}
        unoptimized
      />
    </span>
  );
}
