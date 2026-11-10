import { IsIn } from 'class-validator';

export class UpdateOrderDto {
  @IsIn(['pending', 'completed', 'cancelled'])
  status: string;
}