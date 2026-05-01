import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthProxyService } from './auth-proxy.service';

@Controller('candidate')
export class AuthProxyController {
  constructor(private readonly authProxyService: AuthProxyService) {}

  @Post('register')
  async register(@Body() body: { email: string; password: string; name: string }) {
    return this.authProxyService.register(body);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    return this.authProxyService.login(body);
  }

  @HttpCode(HttpStatus.OK)
  @Post('employer/login')
  async employerLogin(@Body() body: { email: string; password: string }) {
    return this.authProxyService.employerLogin(body);
  }

  @Post('transition-token')
  async transitionToken(
    @Body() body: { candidateId: string; sessionId: string },
    @Headers('authorization') authorization?: string,
  ) {
    return this.authProxyService.transitionToken(body, authorization);
  }
}
