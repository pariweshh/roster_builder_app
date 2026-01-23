import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateEmployeeDto,
  UpdateEmployeeDto,
  SetAvailabilityDto,
  SetWeeklyAvailabilityDto,
} from './dto';
import { StoreService } from '../store/store.service';

@Injectable()
export class EmployeeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storeService: StoreService,
  ) {}

  /**
   * Create a new employee for a store
   */
  async create(
    managerId: string,
    storeId: string,
    createEmployeeDto: CreateEmployeeDto,
  ) {
    // Verify store ownership
    await this.storeService.findOne(managerId, storeId);

    const employee = await this.prisma.employee.create({
      data: {
        ...createEmployeeDto,
        storeId,
        priority: createEmployeeDto.priority ?? 3,
      },
      include: {
        availabilities: true,
      },
    });

    return employee;
  }

  /**
   * Get all employees for a store
   */
  async findAllByStore(
    managerId: string,
    storeId: string,
    includeInactive = false,
  ) {
    // Verify store ownership
    await this.storeService.findOne(managerId, storeId);

    const employees = await this.prisma.employee.findMany({
      where: {
        storeId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        availabilities: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
      },
      orderBy: [{ role: 'desc' }, { priority: 'desc' }, { lastName: 'asc' }],
    });

    return employees;
  }

  /**
   * Get a single employee by ID
   */
  async findOne(managerId: string, storeId: string, employeeId: string) {
    // Verify store ownership
    await this.storeService.findOne(managerId, storeId);

    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      include: {
        availabilities: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
      },
    });

    if (!employee) {
      throw new NotFoundException('Employee not found');
    }

    if (employee.storeId !== storeId) {
      throw new ForbiddenException('Employee does not belong to this store');
    }

    return employee;
  }

  /**
   * Update an employee
   */
  async update(
    managerId: string,
    storeId: string,
    employeeId: string,
    updateEmployeeDto: UpdateEmployeeDto,
  ) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    const updatedEmployee = await this.prisma.employee.update({
      where: { id: employeeId },
      data: updateEmployeeDto,
      include: {
        availabilities: {
          orderBy: {
            dayOfWeek: 'asc',
          },
        },
      },
    });

    return updatedEmployee;
  }

  /**
   * Delete an employee (soft delete by setting isActive = false)
   */
  async remove(managerId: string, storeId: string, employeeId: string) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    await this.prisma.employee.update({
      where: { id: employeeId },
      data: { isActive: false },
    });

    return { message: 'Employee deactivated successfully' };
  }

  /**
   * Permanently delete an employee
   */
  async hardDelete(managerId: string, storeId: string, employeeId: string) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    await this.prisma.employee.delete({
      where: { id: employeeId },
    });

    return { message: 'Employee permanently deleted' };
  }

  /**
   * Set availability for a single day
   */
  async setAvailability(
    managerId: string,
    storeId: string,
    employeeId: string,
    setAvailabilityDto: SetAvailabilityDto,
  ) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    const { dayOfWeek, startTime, endTime, isAvailable } = setAvailabilityDto;

    // Validate time range
    this.validateTimeRange(startTime, endTime);

    const availability = await this.prisma.employeeAvailability.upsert({
      where: {
        employeeId_dayOfWeek: {
          employeeId,
          dayOfWeek,
        },
      },
      update: {
        startTime,
        endTime,
        isAvailable: isAvailable ?? true,
      },
      create: {
        employeeId,
        dayOfWeek,
        startTime,
        endTime,
        isAvailable: isAvailable ?? true,
      },
    });

    return availability;
  }

  /**
   * Set availability for multiple days at once
   */
  async setWeeklyAvailability(
    managerId: string,
    storeId: string,
    employeeId: string,
    setWeeklyAvailabilityDto: SetWeeklyAvailabilityDto,
  ) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    const { availabilities } = setWeeklyAvailabilityDto;

    // Validate all time ranges
    availabilities.forEach((a) =>
      this.validateTimeRange(a.startTime, a.endTime),
    );

    // Use transaction to update all availabilities atomically
    const results = await this.prisma.$transaction(
      availabilities.map((availability) =>
        this.prisma.employeeAvailability.upsert({
          where: {
            employeeId_dayOfWeek: {
              employeeId,
              dayOfWeek: availability.dayOfWeek,
            },
          },
          update: {
            startTime: availability.startTime,
            endTime: availability.endTime,
            isAvailable: availability.isAvailable ?? true,
          },
          create: {
            employeeId,
            dayOfWeek: availability.dayOfWeek,
            startTime: availability.startTime,
            endTime: availability.endTime,
            isAvailable: availability.isAvailable ?? true,
          },
        }),
      ),
    );

    return results;
  }

  /**
   * Get all availabilities for an employee
   */
  async getAvailabilities(
    managerId: string,
    storeId: string,
    employeeId: string,
  ) {
    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    const availabilities = await this.prisma.employeeAvailability.findMany({
      where: { employeeId },
      orderBy: { dayOfWeek: 'asc' },
    });

    const allDays = [
      'MONDAY',
      'TUESDAY',
      'WEDNESDAY',
      'THURSDAY',
      'FRIDAY',
      'SATURDAY',
      'SUNDAY',
    ] as const;

    return allDays.map((day) => {
      const existing = availabilities.find((a) => a.dayOfWeek === day);
      return {
        dayOfWeek: day,
        startTime: existing?.startTime ?? null,
        endTime: existing?.endTime ?? null,
        isAvailable: existing?.isAvailable ?? false,
      };
    });
  }

  /**
   * Update employee priority
   */
  async updatePriority(
    managerId: string,
    storeId: string,
    employeeId: string,
    priority: number,
  ) {
    if (priority < 1 || priority > 5) {
      throw new BadRequestException('Priority must be between 1 and 5');
    }

    // Verify employee exists and belongs to store
    await this.findOne(managerId, storeId, employeeId);

    const updatedEmployee = await this.prisma.employee.update({
      where: { id: employeeId },
      data: { priority },
    });

    return updatedEmployee;
  }

  /**
   * Validate that start time is before end time
   */
  private validateTimeRange(startTime: string, endTime: string) {
    const [startHour, startMin] = startTime.split(':').map(Number);
    const [endHour, endMin] = endTime.split(':').map(Number);

    const startMinutes = startHour * 60 + startMin;
    const endMinutes = endHour * 60 + endMin;

    if (startMinutes >= endMinutes) {
      throw new BadRequestException('Start time must be before end time');
    }
  }
}
