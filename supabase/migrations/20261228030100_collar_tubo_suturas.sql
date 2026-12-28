-- Productos con opciones con precio en la tienda «Paw Mart» (insumos clínicos).
-- Precio de oferta = el de la lista; precio normal = +10 %. 5 unidades por opción.

-- Collar isabelino inflable: S, M, L, XL (sin vencimiento).
insert into private.products (seller_id, name, description, category, brand, species, life_stage, city, product_type, icon,
                              package_size, price, regular_price, stock, status, choice_spec)
select '5bca085c-b90e-4dd0-9c2e-3e75249c3b46', 'Collar isabelino inflable a elección',
       'Collar isabelino inflable. Al agregarlo al carrito eliges la talla: S, M, L o XL. Cada talla tiene su precio.',
       'Varias especies', null, array['Gatos', 'Perros'], 'Todas las etapas', 'Talca', 'Insumos clínicos', '📦',
       'Unidad', 10000, 11000, 20, 'approved',
       '{"label": "Talla", "picks": 1, "max_same": 1, "unit": "collar", "options": ["S", "M", "L", "XL"],
         "variants": {"S":  {"price": 10000, "regular_price": 11000, "stock": 5, "expiry": null},
                      "M":  {"price": 11000, "regular_price": 12100, "stock": 5, "expiry": null},
                      "L":  {"price": 12000, "regular_price": 13200, "stock": 5, "expiry": null},
                      "XL": {"price": 13000, "regular_price": 14300, "stock": 5, "expiry": null}}}'::jsonb
 where not exists (select 1 from private.products where seller_id = '5bca085c-b90e-4dd0-9c2e-3e75249c3b46'
                     and name = 'Collar isabelino inflable a elección');

-- Tubo endotraqueal con balón: 2,0 / 2,5 / 3,0 / 3,5 / 4,5 mm, cada uno con su vencimiento.
insert into private.products (seller_id, name, description, category, brand, species, life_stage, city, product_type, icon,
                              package_size, price, regular_price, stock, status, choice_spec)
select '5bca085c-b90e-4dd0-9c2e-3e75249c3b46', 'Tubo endotraqueal con balón a elección',
       'Tubo endotraqueal con balón. Al agregarlo al carrito eliges el tamaño (diámetro interno). Cada tamaño tiene su precio y su vencimiento.',
       'Varias especies', null, array['Gatos', 'Perros'], 'Todas las etapas', 'Talca', 'Insumos clínicos', '📦',
       'Unidad', 1700, 1870, 25, 'approved',
       '{"label": "Tamaño", "picks": 1, "max_same": 1, "unit": "tubo",
         "options": ["2,0 mm", "2,5 mm", "3,0 mm", "3,5 mm", "4,5 mm"],
         "variants": {"2,0 mm": {"price": 2200, "regular_price": 2420, "stock": 5, "expiry": "2027-09-30"},
                      "2,5 mm": {"price": 2200, "regular_price": 2420, "stock": 5, "expiry": "2027-06-30"},
                      "3,0 mm": {"price": 2200, "regular_price": 2420, "stock": 5, "expiry": "2030-12-31"},
                      "3,5 mm": {"price": 2200, "regular_price": 2420, "stock": 5, "expiry": "2031-06-30"},
                      "4,5 mm": {"price": 1700, "regular_price": 1870, "stock": 5, "expiry": "2027-06-30"}}}'::jsonb
 where not exists (select 1 from private.products where seller_id = '5bca085c-b90e-4dd0-9c2e-3e75249c3b46'
                     and name = 'Tubo endotraqueal con balón a elección');

-- Sutura poliglecaprona 25: stock y vencimiento por calibre (5 packs cada uno, mismo precio).
update private.products
   set choice_spec = '{"label": "Calibre", "picks": 1, "max_same": 1, "unit": "pack", "options": ["3-0", "4-0", "5-0"],
         "variants": {"3-0": {"price": 12000, "regular_price": 13200, "stock": 5, "expiry": "2031-04-30"},
                      "4-0": {"price": 12000, "regular_price": 13200, "stock": 5, "expiry": "2031-01-31"},
                      "5-0": {"price": 12000, "regular_price": 13200, "stock": 5, "expiry": "2031-02-28"}}}'::jsonb,
       description = 'Sutura monofilamento absorbible de poliglecaprona 25, pack de 6 unidades. Al agregarla al carrito eliges el calibre; cada calibre tiene su vencimiento.'
 where id = '2d5d3abd-f19c-4cec-8cbd-a54fbc3dcbd2';
