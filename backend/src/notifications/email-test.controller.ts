import { Controller, Post, Headers, Req, NotFoundException } from "@nestjs/common";
import { EmailService } from "./email.service";

@Controller("development/email")
export class EmailTestController {
  constructor(private readonly email: EmailService) {}
  @Post("test")
  async test(@Req() req: {socket:{remoteAddress?:string}}, @Headers("x-halo-email-test") token?: string) {
    if (process.env.NODE_ENV !== "development" || process.env.RENDER ||
        !["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "") ||
        !process.env.EMAIL_TEST_TOKEN || token !== process.env.EMAIL_TEST_TOKEN) throw new NotFoundException();
    return this.email.send("halosalonapp@gmail.com","Halo Salon email delivery test","<p>Halo Salon development email delivery test.</p>",
      "halo-development-email-test-"+new Date().toISOString().slice(0,10));
  }
}
