const fs = require('fs');
let code = fs.readFileSync('src/components/MainMenu.tsx', 'utf8');

// 1. Add previewShipIndex state
code = code.replace(
  "const [menuTab, setMenuTab] = useState<'decoller' | 'hangar' | 'atelier'>('decoller');\n  const activeShip = ships[selectedShipIndex] || ships[0];",
  `const [menuTab, setMenuTab] = useState<'decoller' | 'hangar' | 'atelier'>('decoller');\n  const [previewShipIndex, setPreviewShipIndex] = useState<number>(selectedShipIndex);\n\n  useEffect(() => {\n    setPreviewShipIndex(selectedShipIndex);\n  }, [selectedShipIndex]);\n\n  const activeShip = menuTab === 'hangar' ? (ships[previewShipIndex] || ships[0]) : (ships[selectedShipIndex] || ships[0]);`
);

// 2. Update SkinsSelector props
code = code.replace(
  `            <SkinsSelector\n              ships={ships}\n              selectedShipIndex={selectedShipIndex}\n              unlockedShipsIds={unlockedShipsIds}\n              totalGems={totalGems}\n              onSelectShip={onSelectShip}\n              onBuyShip={onBuyShip}\n            />`,
  `            <SkinsSelector\n              ships={ships}\n              selectedShipIndex={selectedShipIndex}\n              previewShipIndex={previewShipIndex}\n              unlockedShipsIds={unlockedShipsIds}\n              totalGems={totalGems}\n              onPreviewShip={(index) => {\n                setPreviewShipIndex(index);\n                if (unlockedShipsIds.includes(ships[index].id)) {\n                  onSelectShip(index);\n                }\n              }}\n            />`
);

// 3. Add Buy button in Ship Details Card
const detailsCardMatch = `              <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase mb-1">
                <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />
                TALENT ACTIF SUR-CADENCÉ :
              </div>`;
const replacementDetails = `              <div className="flex justify-between items-start mb-1">
                <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase">
                  <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />
                  TALENT ACTIF :
                </div>
                {!unlockedShipsIds.includes(activeShip.id) && (
                  <button
                    onClick={() => {
                      if (totalGems >= activeShip.cost) {
                        playSound('collect');
                        onBuyShip(activeShip.id, activeShip.cost);
                        onSelectShip(previewShipIndex);
                      }
                    }}
                    disabled={totalGems < activeShip.cost}
                    className={\`font-orbitron font-black text-xs px-3 py-1.5 rounded-lg shadow-md transition-colors \${
                      totalGems >= activeShip.cost 
                        ? 'bg-blue-500 hover:bg-lime-500 active:bg-lime-500 text-white cursor-pointer' 
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }\`}
                  >
                    ACHETER
                  </button>
                )}
              </div>`;

code = code.replace(detailsCardMatch, replacementDetails);

fs.writeFileSync('src/components/MainMenu.tsx', code);
console.log("Patch applied!");
