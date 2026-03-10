import { IsString, IsOptional, Matches, MinLength, MaxLength } from 'class-validator';

/** E.164 or common formats: digits, +, spaces, dashes, parentheses */
const PHONE_REGEX = /^[\d+\s\-()]{10,20}$/;

export class RingOutDto {
  @IsString()
  @MinLength(10, { message: 'Phone number must be at least 10 characters' })
  @MaxLength(20)
  @Matches(PHONE_REGEX, { message: 'Phone number can only contain digits, +, spaces, dashes, and parentheses' })
  to!: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(PHONE_REGEX, { message: 'From number can only contain digits, +, spaces, dashes, and parentheses' })
  from?: string;
}
