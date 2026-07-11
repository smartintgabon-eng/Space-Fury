const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf8');

code = code.replace(/if \(cleanCode === 'Jspace14v'\) {[\s\S]*?return { \s*success: true, \s*message: '[^']*' \s*};\s*}/g, `if (cleanCode.toLowerCase() === 'jspace14v') {
      setTotalGems(prev => prev + 4000);
      setUnlockedShipsIds(prev => prev.includes('phoenix-vert') ? prev : [...prev, 'phoenix-vert']);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez déverrouillé le "Phoenix Vert" et obtenu 4000 Émeraudes ! 🚀✨' 
      };
    }`);

code = code.replace(/if \(cleanCode === 'Dapp12b'\) {[\s\S]*?return { \s*success: true, \s*message: '[^']*' \s*};\s*}/g, `if (cleanCode.toLowerCase() === 'dapp12b') {
      setTotalGems(prev => prev + 4000);
      setUnlockedShipsIds(prev => prev.includes('eclair-diamant') ? prev : [...prev, 'eclair-diamant']);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez déverrouillé l’"Éclair Diamant" et obtenu 4000 Émeraudes ! ⚡💎' 
      };
    }`);

code = code.replace(/if \(cleanCode === 'Money@dj24'\) {[\s\S]*?return { \s*success: true, \s*message: '[^']*' \s*};\s*}/g, `if (cleanCode.toLowerCase() === 'money@dj24') {
      setTotalGems(prev => prev + 1500);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez obtenu 1500 Émeraudes supplémentaires ! 💚💰' 
      };
    }`);

fs.writeFileSync('src/App.tsx', code);
