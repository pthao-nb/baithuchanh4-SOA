import {
  Injectable, NotFoundException, BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Order } from './entities/order.entity';
import { OrderItem } from '../order-items/entities/order-item.entity';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';

const PRODUCT_SERVICE_URL = 'http://localhost:3001';

@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly itemRepo: Repository<OrderItem>,
  ) {}

  // Gọi Product Service (BTH3) lấy thông tin sản phẩm
    private async getProduct(productId: number, auth: string) {
    const res = await fetch(`${PRODUCT_SERVICE_URL}/products/${productId}`, {
      headers: { Authorization: auth },
    }).catch(() => null);
    if (!res) {
      throw new ServiceUnavailableException(
        'Không kết nối được Product Service (cổng 3001)',
      );
    }
    if (res.status === 404) {
      throw new NotFoundException(`Không tìm thấy sản phẩm có ID là ${productId}`);
    }
    if (!res.ok) {
      throw new ServiceUnavailableException('Product Service trả về lỗi');
    }
    return res.json();
  }

  // GET /orders
  findAll() {
    return this.orderRepo.find({ relations: { items: true } });
  }

  // GET /orders/:id
  async findOne(id: number) {
    const order = await this.orderRepo.findOne({
      where: { id },
      relations: { items: true },
    });
    if (!order) {
      throw new NotFoundException(`Không tìm thấy đơn hàng có ID là ${id}`);
    }
    return order;
  }

  // POST /orders (kiểm tra tồn kho trước khi tạo)
  async create(dto: CreateOrderDto, auth: string) {
    const requested = dto.items ?? [];

    // Bước 1: kiểm tra tồn kho tất cả mặt hàng trước khi tạo gì cả
    const checked: { product: any; quantity: number }[] = [];
    for (const it of requested) {
      const product = await this.getProduct(it.productId, auth);
      if (Number(product.quantity) < it.quantity) {
        throw new BadRequestException(
          `Sản phẩm "${product.name}" chỉ còn ${product.quantity}, không đủ ${it.quantity}`,
        );
      }
      checked.push({ product, quantity: it.quantity });
    }

    // Bước 2: tạo đơn hàng
    const order = await this.orderRepo.save(
      this.orderRepo.create({
        customerName: dto.customerName,
        customerEmail: dto.customerEmail,
        status: 'pending',
        totalAmount: 0,
      }),
    );

    // Bước 3: tạo các mặt hàng và tính tổng tiền
    let total = 0;
    for (const { product, quantity } of checked) {
      const unitPrice = Number(product.price);
      const totalPrice = quantity * unitPrice;
      total += totalPrice;
      await this.itemRepo.save(
        this.itemRepo.create({
          orderId: order.id,
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice,
          totalPrice,
        }),
      );
    }
    await this.orderRepo.update(order.id, { totalAmount: total });

    return this.findOne(order.id);
  }

  // PUT /orders/:id (cập nhật trạng thái)
  async updateStatus(id: number, dto: UpdateOrderDto) {
    const order = await this.findOne(id);
    order.status = dto.status;
    return this.orderRepo.save(order);
  }

  // DELETE /orders/:id
  async remove(id: number) {
    const order = await this.findOne(id);
    await this.orderRepo.remove(order);
    return { message: `Đã xóa đơn hàng ${id}` };
  }
}