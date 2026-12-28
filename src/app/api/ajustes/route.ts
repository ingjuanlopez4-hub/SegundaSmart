import { handle } from "@/lib/messaging/api";
import { saveProfile } from "@/lib/profile";
import { profileInput } from "@/lib/profile-input";

export const PUT = (request: Request) => handle(request, profileInput, saveProfile);
