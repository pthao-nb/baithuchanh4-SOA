import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OrderItem } from './entities/order-item.entity';
import { Order } from '../orders/entities/order.entity';
import { CreateOrderItemDto } from './dto/create-order-item.dto';
import { UpdateOrderItemDto } from './dto/update-order-item.dto';

@Injectable()
export class OrderItemsService {
  constructor(
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
  ) {}

  // Tính lại tổng tiền của đơn hàng từ các mặt hàng
  private async recalcOrderTotal(orderId: number) {
    const items = await this.itemRepo.find({ where: { orderId } });
    const total = items.reduce((sum, i) => sum + Number(i.totalPrice), 0);
    await this.orderRepo.update(orderId, { totalAmount: total });
  }

  // GET /order_items
  findAll() {
    return this.itemRepo.find();
  }

  // GET /order_items/:id
  async findOne(id: number) {
    const item = await this.itemRepo.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Không tìm thấy mặt hàng có ID là ${id}`);
    }
    return item;
  }

  // POST /order_items
  async create(dto: CreateOrderItemDto) {
    const order = await this.orderRepo.findOne({ where: { id: dto.orderId } });
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng có ID là ${dto.orderId}`);
    }
    const item = this.itemRepo.create({
      ...dto,
      totalPrice: dto.quantity * dto.unitPrice,
    });
    const saved = await this.itemRepo.save(item);
    await this.recalcOrderTotal(dto.orderId);
    return saved;
  }

  // PUT /order_items/:id
  async update(id: number, dto: UpdateOrderItemDto) {
    const item = await this.findOne(id);
    Object.assign(item, dto);
    item.totalPrice = item.quantity * Number(item.unitPrice);
    const saved = await this.itemRepo.save(item);
    await this.recalcOrderTotal(item.orderId);
    return saved;
  }

  // DELETE /order_items/:id
  async remove(id: number) {
    const item = await this.findOne(id);
    await this.itemRepo.remove(item);
    await this.recalcOrderTotal(item.orderId);
    return { message: `Đã xóa mặt hàng ${id}` };
  }
}