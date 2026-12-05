// The boss trial worker (Stage AB, AB4): plays the trial it is sent (trialRun.ts) and posts each variant as it ends.
import { runTrial, type TrialReply, type TrialRequest } from "./trialRun";

const post = (reply: TrialReply): void => (self as unknown as { postMessage: (m: TrialReply) => void }).postMessage(reply);

self.onmessage = (event: MessageEvent<TrialRequest>) => runTrial(event.data, post);
