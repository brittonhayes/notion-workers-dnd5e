import { Worker } from "@notionhq/workers";
import { register as registerSpell } from "./tools/spell.js";
import { register as registerMonster } from "./tools/monster.js";
import { register as registerClass } from "./tools/class.js";
import { register as registerRace } from "./tools/race.js";
import { register as registerBackground } from "./tools/background.js";
import { register as registerSubclass } from "./tools/subclass.js";
import { register as registerEquipment } from "./tools/equipment.js";
import { register as registerRule } from "./tools/rule.js";
import { register as registerFeature } from "./tools/feature.js";

const worker = new Worker();
export default worker;

registerSpell(worker);
registerMonster(worker);
registerClass(worker);
registerRace(worker);
registerBackground(worker);
registerSubclass(worker);
registerEquipment(worker);
registerRule(worker);
registerFeature(worker);
