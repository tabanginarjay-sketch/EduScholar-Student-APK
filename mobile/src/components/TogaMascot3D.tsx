import React from 'react';

interface TogaHat3DIconProps {
  className?: string;
  animate?: boolean;
}

/**
 * Custom sculptural 3D Graduation Toga Hat (Mortarboard) with beveled royal-blue
 * mortarboard depth, specular lighting, curved skullcap, and independently swaying QC gold tassel.
 */
export const TogaHat3DIcon: React.FC<TogaHat3DIconProps> = ({
  className = 'h-9 w-9',
  animate = true,
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={`select-none ${className}`}
  >
    <defs>
      {/* 3D Top Mortarboard High-Contrast Deep Midnight Obsidian-Navy Gradient (pops against Sapphire Glass Orb!) */}
      <linearGradient id="togaTopBoard" x1="8" y1="12" x2="54" y2="38" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#334E88" />
        <stop offset="35%" stopColor="#12244D" />
        <stop offset="75%" stopColor="#08132B" />
        <stop offset="100%" stopColor="#040A18" />
      </linearGradient>

      {/* Crisp Specular Glass Reflection Ridge across Top Mortarboard */}
      <linearGradient id="togaSpecular" x1="12" y1="13" x2="42" y2="30" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
        <stop offset="50%" stopColor="#BAE6FD" stopOpacity="0.22" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>

      {/* 3D Beveled Board Thickness (Left & Right Extrusion) */}
      <linearGradient id="togaBevelLeft" x1="7" y1="26" x2="32" y2="41" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#1E3A8A" />
        <stop offset="100%" stopColor="#050C1F" />
      </linearGradient>
      <linearGradient id="togaBevelRight" x1="32" y1="41" x2="57" y2="26" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#07122B" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>

      {/* 3D Curved Skullcap Cylinder Shading */}
      <linearGradient id="togaSkullcap" x1="17" y1="36" x2="47" y2="48" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#040A18" />
        <stop offset="30%" stopColor="#172F66" />
        <stop offset="50%" stopColor="#3B6AD4" />
        <stop offset="76%" stopColor="#0E2048" />
        <stop offset="100%" stopColor="#030712" />
      </linearGradient>

      {/* Metallic QC Gold Gradient for Button, Trim & Tassel */}
      <linearGradient id="togaGold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="45%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#D97706" />
      </linearGradient>

      <radialGradient id="togaGoldButton" cx="38%" cy="32%" r="65%">
        <stop offset="0%" stopColor="#FEFCE8" />
        <stop offset="55%" stopColor="#FBBF24" />
        <stop offset="100%" stopColor="#B45309" />
      </radialGradient>

      <filter id="togaSoftDrop" x="-18%" y="-18%" width="136%" height="146%">
        <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#020612" floodOpacity="0.65" />
      </filter>
    </defs>

    {/* Contact shadow beneath skullcap */}
    <ellipse cx="32" cy="52.5" rx="14.5" ry="3.4" fill="#040B1A" fillOpacity="0.34" />

    {/* 3D Curved Skullcap Base */}
    <g filter="url(#togaSoftDrop)">
      <path
        d="M17.5 32.5V43.8C17.5 47.4 24 50.6 32 50.6C40 50.6 46.5 47.4 46.5 43.8V32.5L32 39.2L17.5 32.5Z"
        fill="url(#togaSkullcap)"
      />
      {/* Gold metallic headband rim along skullcap bottom */}
      <path
        d="M17.5 42.6C17.5 46.2 24 49.4 32 49.4C40 49.4 46.5 46.2 46.5 42.6V44.4C46.5 48 40 51.1 32 51.1C24 51.1 17.5 48 17.5 44.4V42.6Z"
        fill="url(#togaGold)"
        fillOpacity="0.92"
      />
    </g>

    {/* 3D Extruded Mortarboard Side Edges (gives real thickness) */}
    <path
      d="M7 25.4L32 37.2V40.8L7 28.6V25.4Z"
      fill="url(#togaBevelLeft)"
    />
    <path
      d="M57 25.4L32 37.2V40.8L57 28.6V25.4Z"
      fill="url(#togaBevelRight)"
    />
    {/* Crisp gold trim pinstripe along front 3D bevel */}
    <path
      d="M7.5 27.6L32 39.2L56.5 27.6"
      stroke="url(#togaGold)"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeOpacity="0.88"
    />

    {/* Top Glossy Diamond Mortarboard Cap with Crisp Luminous Rim */}
    <path
      d="M32 12.2L57 25.2L32 37.4L7 25.2L32 12.2Z"
      fill="url(#togaTopBoard)"
      stroke="#FFFFFF"
      strokeWidth="1.25"
      strokeOpacity="0.88"
      strokeLinejoin="round"
    />

    {/* Specular glass reflection highlight on upper-left half of board */}
    <path
      d="M32 13.4L47.5 21.4C40 23.2 28.5 26 19.2 29.8L9.6 25.2L32 13.4Z"
      fill="url(#togaSpecular)"
    />

    {/* Animated Swinging QC Gold Tassel Cord & Fringe */}
    <g className={animate ? 'toga-tassel-sway' : undefined}>
      {/* Gold cord draped from center button over right corner */}
      <path
        d="M32 24.4C39.5 24.8 47.6 26.6 51.8 30.2C53 31.3 53.6 33.4 53.6 36.4"
        stroke="url(#togaGold)"
        strokeWidth="2.1"
        strokeLinecap="round"
        fill="none"
      />
      {/* Tassel knot bead */}
      <circle cx="53.6" cy="37.4" r="2.1" fill="url(#togaGoldButton)" />
      {/* Sculpted gold tassel skirt */}
      <path
        d="M51.7 39.1L55.5 39.1L56.8 46.8C55.7 47.6 54.7 48 53.6 48C52.5 48 51.5 47.6 50.4 46.8L51.7 39.1Z"
        fill="url(#togaGold)"
      />
      {/* Tassel highlight threads */}
      <path
        d="M52.9 40.2L52.3 46.5M54.3 40.2L54.9 46.5"
        stroke="#FEF9C3"
        strokeWidth="0.75"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
    </g>

    {/* 3D Metallic Center Gold Cap Button */}
    <ellipse cx="32" cy="24.5" rx="3.4" ry="2.2" fill="url(#togaGoldButton)" />
    <ellipse cx="31.2" cy="23.9" rx="1.2" ry="0.7" fill="#FEFCE8" fillOpacity="0.85" />

    {/* Delicate Sparkle Glint off Left Mortarboard Tip */}
    <g className={animate ? 'toga-glint-twinkle' : undefined}>
      <path
        d="M14.5 14.2L15.3 16.4L17.5 17.2L15.3 18L14.5 20.2L13.7 18L11.5 17.2L13.7 16.4L14.5 14.2Z"
        fill="#FEF08A"
      />
    </g>
  </svg>
);

interface TogaOrb3DProps {
  animate?: boolean;
  tiltX?: number;
  tiltY?: number;
  dragging?: boolean;
  size?: 'md' | 'sm';
}

/**
 * Floating 3D Sapphire Glass Orb housing the animated Graduation Toga Hat,
 * complete with 3D orbital gold/sky halo ring, glossy spherical specular highlights,
 * dynamic drag tilt, and breathing ground levitation shadow.
 */
export const TogaOrb3D: React.FC<TogaOrb3DProps> = ({
  animate = true,
  tiltX = 0,
  tiltY = 0,
  dragging = false,
  size = 'md',
}) => {
  const isSmall = size === 'sm';
  const dim = isSmall ? 'h-11 w-11' : 'h-[58px] w-[58px]';
  const iconDim = isSmall ? 'h-8 w-8' : 'h-[44px] w-[44px]';

  return (
    <div
      className={`relative flex flex-col items-center justify-center select-none ${
        isSmall ? 'w-11 h-11' : 'w-[62px] h-[68px]'
      }`}
      style={{ perspective: '460px' }}
    >
      {/* 3D Floating Sphere + Toga Hat Stage */}
      <div
        className={`relative ${dim} flex items-center justify-center ${
          animate && !dragging ? 'toga-3d-float' : ''
        }`}
        style={{
          transformStyle: 'preserve-3d',
          transform: dragging
            ? `scale(1.09) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`
            : undefined,
          transition: dragging ? 'transform 60ms linear' : 'transform 260ms cubic-bezier(0.22,1,0.36,1)',
        }}
      >
        {/* 3D Tilted Orbital Gold-Sky Halo Ring */}
        {!isSmall && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -inset-1.5 rounded-full border-[1.75px] border-t-amber-300/90 border-r-sky-300/75 border-b-blue-400/25 border-l-sky-200/45 ${
              animate ? 'toga-3d-orbit' : ''
            }`}
            style={{
              transform: animate ? undefined : 'rotateX(70deg) rotateZ(24deg)',
            }}
          />
        )}

        {/* Glossy 3D Sapphire-Sky Liquid Glass Sphere */}
        <div
          className="relative w-full h-full rounded-full flex items-center justify-center overflow-hidden"
          style={{
            background:
              'radial-gradient(circle at 30% 22%, #E0F2FE 0%, #60A5FA 32%, #2563EB 66%, #1E3A8A 100%)',
            boxShadow: dragging
              ? '0 20px 36px -8px rgba(15, 42, 110, 0.72), 0 0 26px -4px rgba(56, 189, 248, 0.7), inset 0 2px 3px rgba(255,255,255,0.78), inset 0 -6px 12px rgba(6, 15, 38, 0.55)'
              : '0 14px 28px -8px rgba(15, 42, 110, 0.62), 0 0 20px -6px rgba(59, 130, 246, 0.55), inset 0 2px 3px rgba(255,255,255,0.72), inset 0 -5px 10px rgba(6, 15, 38, 0.52)',
            border: '1.5px solid rgba(219, 234, 254, 0.85)',
          }}
        >
          {/* Top-Left Specular Glass Crescent Reflection */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-[3px] left-[7px] w-[62%] h-[36%] rounded-full bg-gradient-to-b from-white/55 via-white/18 to-transparent -rotate-12"
          />

          {/* Bottom Rim Warm Gold-Sky Bounce Light */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[2px] inset-x-[16%] h-[22%] rounded-full bg-gradient-to-t from-amber-300/30 via-sky-300/20 to-transparent blur-[2px]"
          />

          {/* Sculpted 3D Graduation Toga Hat */}
          <TogaHat3DIcon className={`relative z-10 ${iconDim} drop-shadow-[0_4px_6px_rgba(4,12,32,0.55)]`} animate={animate} />
        </div>

        {/* Live AI Pulse Dot */}
        {!isSmall && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-0.5 right-0.5 h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#081327] shadow-[0_0_10px_rgba(52,211,153,0.95)] flex items-center justify-center"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-white" />
          </span>
        )}
      </div>

      {/* Synchronized Breathing Levitation Shadow under the Floating 3D Orb */}
      {!isSmall && (
        <span
          aria-hidden="true"
          className={`pointer-events-none mt-1 h-[6px] w-[36px] rounded-full bg-[#071636]/45 dark:bg-sky-400/35 blur-[3.5px] ${
            animate && !dragging ? 'toga-3d-shadow' : 'opacity-25 scale-75'
          }`}
        />
      )}
    </div>
  );
};
