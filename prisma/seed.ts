import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

import {
  AccountStatus,
  PrismaClient,
  UserRole,
} from '../src/generated/prisma/client';

const ADMIN_EMAIL =
  process.env.ADMIN_SEED_EMAIL?.trim() || 'admin@cleanconnect.com';
const ADMIN_PASSWORD =
  process.env.ADMIN_SEED_PASSWORD?.trim() || 'AdminCleanConnect81318!';

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function getSupabaseAdmin() {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env',
    );
  }
  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function ensureAdminUser() {
  const supabase = getSupabaseAdmin();

  let authUserId: string | null = null;

  const created = await supabase.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
  });

  if (created.data.user?.id) {
    authUserId = created.data.user.id;
    console.log(`Auth user created: ${ADMIN_EMAIL}`);
  } else {
    const msg = created.error?.message?.toLowerCase() ?? '';
    const alreadyExists =
      msg.includes('already') ||
      msg.includes('registered') ||
      msg.includes('exists');

    if (!alreadyExists) {
      throw new Error(
        `Failed to create auth admin: ${created.error?.message ?? 'unknown'}`,
      );
    }

    const listed = await supabase.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    if (listed.error) {
      throw new Error(`Failed to list auth users: ${listed.error.message}`);
    }

    const existing = listed.data.users.find(
      (u) => u.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase(),
    );
    if (!existing) {
      throw new Error(
        `Auth user ${ADMIN_EMAIL} reported as existing but was not found`,
      );
    }

    authUserId = existing.id;
    console.log(`Auth user already existed: ${ADMIN_EMAIL}`);
  }

  if (!authUserId) {
    throw new Error('Could not resolve auth user id for admin');
  }

  const existingDb = await prisma.user.findUnique({
    where: { email: ADMIN_EMAIL },
  });

  if (existingDb && existingDb.id !== authUserId) {
    await prisma.user.delete({ where: { id: existingDb.id } });
    console.log(
      'Removed orphan DB user with mismatched id (no Auth counterpart)',
    );
  }

  await prisma.user.upsert({
    where: { id: authUserId },
    update: {
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
      emailVerified: true,
      accountStatus: AccountStatus.ACTIVE,
      banReason: null,
      bannedAt: null,
    },
    create: {
      id: authUserId,
      email: ADMIN_EMAIL,
      role: UserRole.ADMIN,
      emailVerified: true,
      accountStatus: AccountStatus.ACTIVE,
    },
  });

  console.log(`Admin ready → ${ADMIN_EMAIL}`);
}

async function main() {
  const services = [
    'Limpieza de hogar',
    'Limpieza de oficinas',
    'Limpieza profunda',
    'Limpieza post-obra',
    'Lavado de tapizados',
    'Limpieza de vidrios',
  ];

  for (const name of services) {
    await prisma.serviceCatalog.upsert({
      where: { name },
      update: {},
      create: { name, isActive: name !== 'Limpieza post-obra' },
    });
  }

  const plans = [
    {
      name: 'Acceso Estándar',
      audience: 'CLIENT' as const,
      durationMonths: 1,
      price: 5.99,
      contactQuota: 5,
      isFeatured: false,
      description: 'Acceso a 5 perfiles de profesionales al mes.',
      isActive: true,
    },
    {
      name: 'Acceso Premium',
      audience: 'CLIENT' as const,
      durationMonths: 1,
      price: 9.99,
      contactQuota: null,
      isFeatured: false,
      description: 'Acceso ilimitado a todos los profesionales.',
      isActive: true,
    },
    {
      name: 'Básico Profesional',
      audience: 'WORKER' as const,
      durationMonths: 1,
      price: 0,
      contactQuota: 2,
      isFeatured: false,
      description:
        'Perfil en el directorio con hasta 2 contactos de clientes al mes.',
      isActive: true,
    },
    {
      name: 'Profesional Pro',
      audience: 'WORKER' as const,
      durationMonths: 1,
      price: 4.99,
      contactQuota: null,
      isFeatured: true,
      description:
        'Contactos ilimitados y posicionamiento destacado en los listados.',
      isActive: true,
    },
  ];

  const existingPlans = await prisma.planCatalog.count();
  if (existingPlans === 0) {
    await prisma.planCatalog.createMany({ data: plans });
  }

  await ensureCountryWithCities('Argentina', [
    {
      name: 'Buenos Aires',
      districts: ['Palermo', 'Belgrano', 'Recoleta'],
    },
    {
      name: 'Córdoba',
      districts: ['Nueva Córdoba', 'Cerro de las Rosas'],
    },
    {
      name: 'Rosario',
      districts: ['Centro', 'Pichincha'],
    },
  ]);

  await ensureCountryWithCities('Uruguay', [
    {
      name: 'Montevideo',
      districts: ['Pocitos', 'Centro'],
    },
  ]);

  await ensureCountryWithCities(
    'España',
    SPAIN_PROVINCES.map((name) => ({ name, districts: [] })),
  );

  await ensureAdminUser();

  console.log('Seed completed: service catalog, plans, locations, admin');
}

const SPAIN_PROVINCES = [
  'Álava',
  'Albacete',
  'Alicante',
  'Almería',
  'Asturias',
  'Ávila',
  'Badajoz',
  'Barcelona',
  'Burgos',
  'Cáceres',
  'Cádiz',
  'Cantabria',
  'Castellón',
  'Ceuta',
  'Ciudad Real',
  'Córdoba',
  'Cuenca',
  'Girona',
  'Granada',
  'Guadalajara',
  'Guipúzcoa',
  'Huelva',
  'Huesca',
  'Islas Baleares',
  'Jaén',
  'La Coruña',
  'La Rioja',
  'Las Palmas',
  'León',
  'Lleida',
  'Lugo',
  'Madrid',
  'Málaga',
  'Melilla',
  'Murcia',
  'Navarra',
  'Ourense',
  'Palencia',
  'Pontevedra',
  'Salamanca',
  'Santa Cruz de Tenerife',
  'Segovia',
  'Sevilla',
  'Soria',
  'Tarragona',
  'Teruel',
  'Toledo',
  'Valencia',
  'Valladolid',
  'Vizcaya',
  'Zamora',
  'Zaragoza',
];

async function ensureCountryWithCities(
  countryName: string,
  cities: { name: string; districts: string[] }[],
) {
  let country = await prisma.country.findUnique({
    where: { name: countryName },
  });

  if (!country) {
    country = await prisma.country.create({
      data: { name: countryName, isActive: true },
    });
    console.log(`Country created: ${countryName}`);
  }

  for (const cityDef of cities) {
    let city = await prisma.city.findUnique({
      where: {
        countryId_name: { countryId: country.id, name: cityDef.name },
      },
    });

    if (!city) {
      city = await prisma.city.create({
        data: {
          countryId: country.id,
          name: cityDef.name,
          isActive: true,
        },
      });
    }

    for (const districtName of cityDef.districts) {
      const existingDistrict = await prisma.district.findUnique({
        where: {
          cityId_name: { cityId: city.id, name: districtName },
        },
      });
      if (!existingDistrict) {
        await prisma.district.create({
          data: {
            cityId: city.id,
            name: districtName,
            isActive: true,
          },
        });
      }
    }
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
