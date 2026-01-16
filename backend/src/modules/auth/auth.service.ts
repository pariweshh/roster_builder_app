import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from 'src/prisma/prisma.service';
import { LoginDto, RegisterDto } from './dto';
import { AuthResponse, JwtPayload } from './types';
import * as bcrypt from 'bcrypt';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  //   register a new manager
  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    const { email, password, firstName, lastName, phone } = registerDto;

    // check if email already exists
    const existingManager = await this.prisma.manager.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (existingManager) {
      throw new ConflictException('An account with this email already exists!');
    }

    // Hash password
    const saltRounds =
      this.configService.get<number>('bcrypt.saltRounds') || 10;

    const hashedPassword = await bcrypt.hash(password, saltRounds);

    try {
      const manager = await this.prisma.manager.create({
        data: {
          email: email.toLowerCase(),
          password: hashedPassword,
          firstName,
          lastName,
          phone: phone || null,
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
        },
      });

      //   generate access token
      const accessToken = this.generateToken(manager.id, manager.email);

      return { accessToken, manager };
    } catch (e) {
      if (e instanceof Error) {
        throw new InternalServerErrorException(e.message);
      }
      throw new InternalServerErrorException(
        'Failed to create account. Please try again.',
      );
    }
  }

  //   login a manager
  async login(loginDto: LoginDto): Promise<AuthResponse> {
    const { email, password } = loginDto;

    // find manager by email
    const manager = await this.prisma.manager.findUnique({
      where: { email: email.toLowerCase() },
    });

    if (!manager) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // verify password
    const isPasswordValid = await bcrypt.compare(password, manager.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // generate jwt token
    const accessToken = this.generateToken(manager.id, manager.email);

    return {
      accessToken,
      manager: {
        id: manager.id,
        email: manager.email,
        firstName: manager.firstName,
        lastName: manager.lastName,
        phone: manager.phone,
      },
    };
  }

  //   validate manager by id (used by jwt strategy)
  async validateManagerById(managerId: string) {
    const manager = await this.prisma.manager.findUnique({
      where: { id: managerId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
      },
    });

    if (!manager) {
      throw new UnauthorizedException('Manager not found!');
    }

    return manager;
  }

  private generateToken(managerId: string, email: string): string {
    const payload: JwtPayload = {
      sub: managerId,
      email,
    };

    return this.jwtService.sign(payload);
  }
}
