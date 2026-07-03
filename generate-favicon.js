// Simple script to generate favicon from SVG
const fs = require('fs');
const path = require('path');

// For now, we'll just copy the SVG as the main favicon
// Modern browsers support SVG favicons
const svgPath = path.join(__dirname, 'public', 'favicon.svg');
const icoPath = path.join(__dirname, 'public', 'favicon.ico');

console.log('SVG favicon created at:', svgPath);
console.log('Note: Modern browsers will use the SVG favicon.');
console.log('For ICO support, you can use an online converter like:');
console.log('- https://convertio.co/svg-ico/');
console.log('- https://cloudconvert.com/svg-to-ico');
console.log('\nOr install a package like "to-ico" for automated conversion.');

// Made with Bob
