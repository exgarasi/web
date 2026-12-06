import Image from "next/image";

type BrandLogoProps = {
  variant?: "light" | "dark";
  className: string;
};

const wordmarks = {
  light: "/brand/exgarasi-wordmark-light.png",
  dark: "/brand/exgarasi-wordmark-dark.png",
} as const;

/** The official square PNGs contain transparent padding around a horizontal wordmark. */
export function BrandLogo({ variant = "light", className }: BrandLogoProps) {
  return (
    <span className={`relative inline-block aspect-[2.36/1] shrink-0 overflow-hidden ${className}`}>
      <Image src={wordmarks[variant]} alt="EXGARASI" fill sizes="(max-width: 640px) 136px, 170px" className="object-cover object-center" />
    </span>
  );
}
