import { registerRestSteps } from "./rest.ts";
import { registerSetupSteps } from "./setup.ts";
import { registerUiSteps } from "./ui.ts";

registerSetupSteps();
registerUiSteps();
registerRestSteps();
