import { handle } from "@/lib/messaging/api";
import { linkWhatsApp, setSending, unlinkWhatsApp } from "@/lib/messaging/channel";
import { channelInput, sendingInput, unlinkInput } from "@/lib/messaging/input";

export const POST = (request: Request) => handle(request, channelInput, input => linkWhatsApp(input.businessId, input));
export const PATCH = (request: Request) => handle(request, sendingInput, input => setSending(input.businessId, input.externalId, input.sendingEnabled));
export const DELETE = (request: Request) => handle(request, unlinkInput, input => unlinkWhatsApp(input.businessId, input.externalId));
