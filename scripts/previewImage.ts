// What every link preview image shares: its size, the site's wordmark and how it is saved.
export const previewWidth = 1200;
export const previewHeight = 630;

// Drawn onto the finished image rather than captured from the page, so the text is sharp at the final size. It
// matches the site's wordmark: Palatino, letter-spacing 0.32em, and a soft amber glow behind "Spark".
export const wordmark = `<svg xmlns="http://www.w3.org/2000/svg" width="${previewWidth}" height="${previewHeight}">
	<filter id="glow" x="-20%" y="-100%" width="140%" height="300%"><feGaussianBlur stdDeviation="6" /></filter>
	<g font-family="Palatino Linotype, Palatino, Book Antiqua, serif" font-size="34" letter-spacing="10.9">
		<text x="36" y="74" fill="#ffb35c" fill-opacity="0.45" filter="url(#glow)"><tspan fill-opacity="0">INTERACTIVE </tspan>SPARK</text>
		<text x="36" y="74" fill="#ece4d4" fill-opacity="0.55">INTERACTIVE <tspan fill="#ffd38a" fill-opacity="1">SPARK</tspan></text>
	</g>
</svg>`;

export const previewJpeg = { quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true };
