# CipherStack Logo Design

## Design Concept

The CipherStack logo represents the fusion of **cryptography** (Cipher) and **layered architecture** (Stack), perfectly embodying the application's purpose as a security-focused dependency management tool.

## Visual Elements

### 1. **Hexagonal Stack Layers**
- **Three stacked hexagons** in gradient purple/violet tones (#6366f1 → #8b5cf6 → #c084fc)
- Represents the "Stack" in CipherStack - layered security architecture
- Hexagons symbolize strength, efficiency, and modern tech design
- Each layer represents different security levels or dependency layers

### 2. **Lock Symbol**
- **Golden lock** (#fbbf24) positioned at the center
- Represents security, encryption, and protection
- The lock is the focal point, emphasizing the security aspect
- Keyhole detail adds authenticity and recognizability

### 3. **Dark Background**
- Deep indigo background (#1e1b4b) provides contrast
- Represents the "dark mode" aesthetic popular in developer tools
- Creates a professional, modern appearance

### 4. **Binary Code Pattern** (SVG version)
- Subtle binary digits (101, 110, 011, 100) in the background
- Represents the "Cipher" aspect - encryption and code
- Low opacity (15%) keeps it subtle and non-distracting

## Color Palette

| Color | Hex Code | Usage |
|-------|----------|-------|
| Indigo | #6366f1 | Top hexagon layer |
| Purple | #8b5cf6 | Middle hexagon layer |
| Violet | #a855f7 | Bottom hexagon layer |
| Light Purple | #c084fc | Accent/glow |
| Amber | #fbbf24 | Lock symbol |
| Dark Indigo | #1e1b4b | Background |

## Design Philosophy

### Why This Design is Unique:

1. **Avoids Clichés**: Unlike typical security logos that use shields or simple locks, this design combines geometric abstraction with functional symbolism

2. **Modern & Tech-Forward**: The hexagonal geometry is associated with modern tech (think: blockchain, microservices architecture)

3. **Layered Meaning**: 
   - Visual layers = dependency layers
   - Lock = security/encryption
   - Hexagons = structured, efficient architecture
   - Purple gradient = innovation, creativity, technology

4. **Scalable**: Works at any size from 16x16 favicon to large format
   - Simple enough to be recognizable at small sizes
   - Detailed enough to be interesting at large sizes

5. **Memorable**: The combination of stacked hexagons with a central lock creates a unique, memorable mark

## File Formats

### SVG (favicon.svg)
- Vector format for perfect scaling
- Includes gradient effects and binary code pattern
- Supported by modern browsers
- File: `public/favicon.svg`

### ICO (favicon.ico)
- Raster format for legacy browser support
- 32x32 pixels optimized for browser tabs
- Generated from the HTML canvas tool
- File: `public/favicon.ico`

## Usage Guidelines

### Do's:
✅ Use on dark or light backgrounds (design adapts well)
✅ Maintain aspect ratio when scaling
✅ Use the full-color version whenever possible
✅ Ensure adequate spacing around the logo

### Don'ts:
❌ Don't distort or skew the logo
❌ Don't change the color scheme
❌ Don't add effects or filters
❌ Don't use low-resolution versions for print

## Technical Implementation

The logo is implemented in two ways:

1. **SVG Version**: Used by modern browsers, provides crisp rendering at any size
2. **ICO Version**: Fallback for older browsers, 32x32 pixel raster image

Both are referenced in the application's root route (`src/routes/__root.tsx`):

```tsx
{ rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
```

## Generation Tools

- **SVG**: Hand-coded for precision and optimization
- **ICO**: Generated using the included `create-ico.html` tool
  - Open the file in a browser
  - Click "Download as PNG"
  - Convert PNG to ICO using online tools or the browser's canvas

## Brand Identity

The CipherStack logo establishes a strong brand identity that communicates:
- **Security**: Through the lock symbol
- **Architecture**: Through the layered hexagons
- **Innovation**: Through the modern color palette and geometric design
- **Professionalism**: Through the clean, balanced composition

This design positions CipherStack as a modern, trustworthy, and sophisticated security tool for developers.