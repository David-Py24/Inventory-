import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  surface?: 'sidebar' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, { box: string; svg: string }> = {
  sm: { box: 'h-7 w-7 rounded-md', svg: 'h-4.5 w-4.5' },
  md: { box: 'h-9 w-9 rounded-lg', svg: 'h-5.5 w-5.5' },
  lg: { box: 'h-11 w-11 rounded-lg', svg: 'h-7 w-7' },
};

const SURFACE_CLASSES: Record<NonNullable<BrandLogoProps['surface']>, string> = {
  sidebar: 'border-[#B89260]/45 bg-[#353D2F] text-[#D4AE78]',
  dark: 'border-[#B89260]/45 bg-[#22261D] text-[#D4AE78]',
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  surface = 'sidebar',
  className = '',
}) => {
  const dims = SIZE_CLASSES[size];
  const theme = SURFACE_CLASSES[surface];

  return (
    <div
      className={`flex shrink-0 items-center justify-center border shadow-xs ${dims.box} ${theme} ${className}`}
    >
      <svg
        viewBox="-24 -8 246 252"
        fill="none"
        className={dims.svg}
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M 91 2 C 97 -1 104 0 110 4 C 117 9 121 15 121 22 C 121 30 116 35 109 35 C 104 35 101 30 95 32 C 90 34 86 36 80 40 L 36 65 C 28 70 28 83 35 88 C 40 93 48 92 55 88 L 139 40 C 151 33 166 33 177 41 C 190 50 197 65 197 82 L 197 166 C 197 180 189 190 174 198 L 107 233 C 99 237 91 236 87 230 C 85 227 85 223 85 218 L 85 144 C 85 137 88 134 96 129 L 157 95 C 166 90 172 82 170 73 C 168 65 159 62 150 66 L 66 116 C 58 121 55 128 55 140 L 55 169 A 27.5 27.5 0 0 1 0 169 L 0 82 C 0 62 9 48 25 39 L 91 2 Z"
        />
      </svg>
    </div>
  );
};
