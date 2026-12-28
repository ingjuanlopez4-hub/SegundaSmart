import { handle } from "@/lib/messaging/api";
import { MessagingConflict } from "@/lib/messaging";
import { cancelInput, scheduleInput } from "@/lib/messaging/input";
import { cancelScheduled, scheduleFollowUp, schedulerReady } from "@/lib/messaging/scheduled";

export const POST = (request: Request) => handle(request, scheduleInput, (input, user) => {
  if (!schedulerReady()) throw new MessagingConflict("El servidor no tiene activo el envío programado.");
  return scheduleFollowUp(user, input);
});
export const DELETE = (request: Request) => handle(request, cancelInput, input => cancelScheduled(input.businessId, input.id));
