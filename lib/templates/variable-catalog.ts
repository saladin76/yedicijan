/**
 * Minber al-Aqsa keeps its variable catalogue in this module. Yedicihan keeps its own catalogue in
 * `./variables` (with Minber's campaign-update group added); this re-export keeps the ported imports working
 * against that single catalogue.
 */
export { VARIABLE_CATALOG, type VariableEntry, type VariableGroup } from "./variables";
