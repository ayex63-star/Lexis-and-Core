import fs from 'fs';
import path from 'path';

const filePath = path.join(process.cwd(), 'src/App.tsx');
let content = fs.readFileSync(filePath, 'utf8');

content = content.replace(/tools: \[\{ googleSearch: \{\} \}, \{ urlContext: \{\} \}\],?/g, '');
content = content.replace(/tools: \[\{ googleSearch: \{\} \}\],?/g, '');

fs.writeFileSync(filePath, content, 'utf8');
console.log('Fixed tools');
