import { handle } from "@/lib/messaging/api";
import { registerInquiry } from "@/lib/messaging/assistant";
import { inquiryInput } from "@/lib/messaging/input";

export const POST = (request: Request) => handle(request, inquiryInput, (input, user) => registerInquiry(user, input));
