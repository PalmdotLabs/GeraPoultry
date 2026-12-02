import Image from 'next/image';

export function BrandLogo() {
  return (
    <span className="brand-logo">
      <Image
        src="/branding/gera-g-eggs-packaging.png"
        alt="Gera-G Eggs"
        width={420}
        height={420}
        unoptimized
      />
    </span>
  );
}
