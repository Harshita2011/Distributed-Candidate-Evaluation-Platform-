import { Body, Controller, Get, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { EmployerLoginDto, LoginDto, RegisterDto, TransitionDto, VerifyTransitionDto } from './dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() body: RegisterDto) {
    return this.authService.register(body);
  }

  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(@Body() body: LoginDto) {
    return this.authService.login(body);
  }

  @HttpCode(HttpStatus.OK)
  @Post('employer/login')
  async employerLogin(@Body() body: EmployerLoginDto) {
    return this.authService.employerLogin(body);
  }

  @Post('transition-token')
  async createTransitionToken(
    @Body() body: TransitionDto,
    @Headers('authorization') authorization?: string,
  ) {
    return this.authService.createTransitionToken(body, authorization);
  }

  @HttpCode(HttpStatus.OK)
  @Post('verify-transition-token')
  async verifyTransitionToken(@Body() body: VerifyTransitionDto) {
    return this.authService.verifyTransitionToken(body.token);
  }

  @Get('health')
  async health() {
    return { status: 'ok', service: 'auth-service' };
  }
}
