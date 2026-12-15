import { Body, Controller, Get, Post, Req, UseGuards } from "@nestjs/common/decorators";
import { AuthService } from "./auth.service";
import { RegisterDto } from "./dto/register.dto";
import { ApiBearerAuth, ApiOperation } from "@nestjs/swagger";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { LogoutDto } from "./dto/logout.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { AuthenticatedRequest } from './interfaces/authenticated-request.interface';
import { GoogleLoginDto } from "./dto/google-login.dto";

@ApiBearerAuth('Authentication')
@Controller("/auth")
export class AuthController{
constructor(private readonly authService: AuthService){}

    @Post("/register")
    @ApiOperation({ summary: 'Register a new user' })
    async registerController(@Body() dto : RegisterDto){
        return await this.authService.register(dto);
    }

    @Post("/login")
    @ApiOperation({summary:"Login a user"})
    async loginController(@Body () dto : LoginDto){
        return this.authService.login(dto)
    }
    @Post('refresh')
   @ApiOperation({ summary: 'Refresh access and refresh tokens' })
    async refreshController(@Body() dto: RefreshTokenDto) {
  return this.authService.refresh(dto);
}
    @Post('logout')
   @ApiOperation({ summary: 'Logout and revoke refresh token' })
   async logoutController(@Body() dto: LogoutDto) {
   return this.authService.logout(dto);
}
   @Get('me')
   @UseGuards(JwtAuthGuard)
   @ApiBearerAuth()
   @ApiOperation({ summary: 'Get current user profile' })
   getProfile(@Req() req: AuthenticatedRequest) {
   return req.user;
}

@Post('google')
@ApiOperation({ summary: 'Login or register using Google' })
async googleLoginController(@Body() dto: GoogleLoginDto) {
  return this.authService.googleLogin(dto);
}
    




}