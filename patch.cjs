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
const detailsCardMatch = `              <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase mb-1">\n                <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />\n                TALENT ACTIF SUR-CADENCÉ :\n              </div>`;
const replacementDetails = `              <div className="flex justify-between items-start mb-1">\n                <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase">\n                  <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />\n                  TALENT ACTIF :\n                </div>\n                {!unlockedShipsIds.includes(activeShip.id) && (\n                  <button\n                    onClick={() => {\n                      if (totalGems >= activeShip.cost) {\n                        onBuyShip(activeShip.id, activeShip.cost);\n                        onSelectShip(previewShipIndex);\n                      }\n                    }}\n                    disabled={totalGems < activeShip.cost}\n                    className={\`font-orbitron font-black text-xs px-3 py-1.5 rounded-lg shadow-md transition-colors \${\n                      totalGems >= activeShip.cost \n                        ? 'bg-blue-500 hover:bg-lime-500 active:bg-lime-500 text-white cursor-pointer' \n                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'\n                    }\`}\n                  >\n                    ACHETER\n                  </button>\n                )}\n              </div>`;

code = code.replace(detailsCardMatch, replacementDetails);

fs.writeFileSync('src/components/MainMenu.tsx', code);
console.log("Patch applied!");
