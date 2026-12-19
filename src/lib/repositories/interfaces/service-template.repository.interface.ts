import type {
    Part,
    ServiceCategory,
    ServiceTemplate,
    TemplateDefaultPart,
    TicketPriority,
} from '@prisma/client';

export interface ServiceTemplateFilters {
    category?: ServiceCategory;
    isActive?: boolean;
    search?: string;
}

export interface ServiceTemplateCreateInput {
    name: string;
    category: ServiceCategory;
    defaultTitle: string;
    defaultDescription: string;
    defaultPriority?: TicketPriority;
    estimatedDuration?: number | null;
    laborCost?: number | null;
    isActive?: boolean;
    color?: string | null;
    icon?: string | null;
}

export interface ServiceTemplateUpdateInput extends Partial<ServiceTemplateCreateInput> {}

export type ServiceTemplateWithParts = ServiceTemplate & {
    defaultParts: Array<TemplateDefaultPart & { part: Part }>;
};

export type ServiceTemplateWithCounts = ServiceTemplateWithParts & {
    _count: {
        tickets: number;
        usages: number;
    };
};

export interface IServiceTemplateRepository {
    findById(id: string): Promise<ServiceTemplate | null>;
    findByIdWithParts(id: string): Promise<ServiceTemplateWithParts | null>;
    findMany(filters?: ServiceTemplateFilters): Promise<ServiceTemplateWithCounts[]>;
    create(data: ServiceTemplateCreateInput, createdById?: string): Promise<ServiceTemplate>;
    update(id: string, data: ServiceTemplateUpdateInput, updatedById?: string): Promise<ServiceTemplate>;
    delete(id: string): Promise<ServiceTemplate>;
    count(filters?: ServiceTemplateFilters): Promise<number>;
}
