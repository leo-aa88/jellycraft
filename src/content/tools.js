/** Ferramentas: quatro tipos, cada um em três materiais cada vez melhores. */
import { PICKAXE } from './tool-types.js';

const FIRST_TOOL_ID = 24;
const TIERS = 3;
const TYPE_NAMES = ['Picareta', 'Machado', 'Pá', 'Espada'];
const MATERIAL_NAMES = ['de Tábua', 'de Basalto', 'de Âmbar'];
const MATERIAL_COLORS = ['#a98b6c', '#6d8580', '#f0a020'];
const MATERIAL_USES = [60, 150, 520];

/** Diz se um item é ferramenta. */
export const isTool = (id) => id >= FIRST_TOOL_ID;

/** Número do item de uma ferramenta; `tier` vai de 1 (tábua) a 3 (âmbar). */
export const toolId = (type, tier) => FIRST_TOOL_ID + type * TIERS + tier - 1;

/** Tipo da ferramenta: picareta, machado, pá ou espada. */
export const toolType = (id) => Math.floor((id - FIRST_TOOL_ID) / TIERS);

/** Nível do material: 1 tábua, 2 basalto, 3 âmbar. */
export const toolTier = (id) => ((id - FIRST_TOOL_ID) % TIERS) + 1;

/** Quantos usos uma ferramenta nova aguenta. */
export const maxUses = (id) => MATERIAL_USES[toolTier(id) - 1];

/** Nome da picareta mais simples que consegue coletar um bloco daquele nível. */
export const pickaxeNameForTier = (tier) => `${TYPE_NAMES[PICKAXE]} ${MATERIAL_NAMES[tier - 1]}`;

/** Lista com o número, o nome e a cor de todas as ferramentas. */
export const TOOLS = TYPE_NAMES.flatMap((typeName, type) =>
  MATERIAL_NAMES.map((material, index) => ({
    id: toolId(type, index + 1),
    name: `${typeName} ${material}`,
    color: MATERIAL_COLORS[index],
    hardness: 1,
  })),
);
