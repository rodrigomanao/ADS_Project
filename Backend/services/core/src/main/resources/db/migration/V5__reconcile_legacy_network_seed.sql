-- V3 was changed after some local databases had already applied its original two-line demo seed.
-- Reconcile only that exact legacy seed; fresh databases already contain these Metro Mondego rows.
INSERT INTO network_stop (id, name)
SELECT seed.id, seed.name
FROM (VALUES
    ('stop-republica', 'República'),
    ('stop-mercado', 'Mercado'),
    ('stop-camara', 'Câmara'),
    ('stop-loja-de-cidadao', 'Loja de Cidadão'),
    ('stop-portagem', 'Portagem'),
    ('stop-parque', 'Parque'),
    ('stop-colegios', 'Colégios'),
    ('stop-arregaca', 'Arregaça'),
    ('stop-norton-de-matos', 'Norton de Matos'),
    ('stop-sao-jose', 'São José'),
    ('stop-solum', 'Solum'),
    ('stop-fernando-namora', 'Fernando Namora'),
    ('stop-casa-branca', 'Casa Branca'),
    ('stop-vale-das-flores', 'Vale das Flores'),
    ('stop-portela', 'Portela'),
    ('stop-quinta-da-ponte', 'Quinta da Ponte'),
    ('stop-ceira', 'Ceira'),
    ('stop-sobral-de-ceira', 'Sobral de Ceira'),
    ('stop-vale-de-acor', 'Vale de Açor'),
    ('stop-tremoa', 'Trémoa'),
    ('stop-moinhos', 'Moinhos'),
    ('stop-lobazes', 'Lobazes'),
    ('stop-miranda-do-corvo', 'Miranda do Corvo'),
    ('stop-corvo', 'Corvo'),
    ('stop-padrao', 'Padrão'),
    ('stop-meiral', 'Meiral'),
    ('stop-lousa-parque-de-exposicoes', 'Lousã – Parque de Exposições'),
    ('stop-lousa-estacao', 'Lousã – Estação'),
    ('stop-casal-do-espirito-santo', 'Casal do Espírito Santo'),
    ('stop-casal-de-santo-antonio', 'Casal de Santo António'),
    ('stop-serpins', 'Serpins'),
    ('stop-coimbra-b', 'Coimbra-B'),
    ('stop-casa-do-sal', 'Casa do Sal'),
    ('stop-acude', 'Açude'),
    ('stop-arnado', 'Arnado'),
    ('stop-aeminium', 'Aeminium')
) AS seed(id, name)
WHERE EXISTS (SELECT 1 FROM network_line WHERE id = 'line-1' AND designation = 'Line 1')
  AND EXISTS (SELECT 1 FROM network_line WHERE id = 'line-2' AND designation = 'Line 2')
  AND NOT EXISTS (SELECT 1 FROM network_stop WHERE id = seed.id);

DELETE FROM stop_on_line
WHERE line_id IN ('line-1', 'line-2')
  AND EXISTS (SELECT 1 FROM network_line WHERE id = 'line-1' AND designation = 'Line 1')
  AND EXISTS (SELECT 1 FROM network_line WHERE id = 'line-2' AND designation = 'Line 2');

INSERT INTO network_line (id, designation)
SELECT 'line-3', 'Coimbra-B – República'
WHERE EXISTS (SELECT 1 FROM network_line WHERE id = 'line-1' AND designation = 'Line 1')
  AND EXISTS (SELECT 1 FROM network_line WHERE id = 'line-2' AND designation = 'Line 2')
  AND NOT EXISTS (SELECT 1 FROM network_line WHERE id = 'line-3');

INSERT INTO stop_on_line (line_id, position, stop_id)
SELECT seed.line_id, seed.position, seed.stop_id
FROM (VALUES
    ('line-1', 1, 'stop-republica'),
    ('line-1', 2, 'stop-mercado'),
    ('line-1', 3, 'stop-camara'),
    ('line-1', 4, 'stop-loja-de-cidadao'),
    ('line-1', 5, 'stop-portagem'),
    ('line-1', 6, 'stop-parque'),
    ('line-1', 7, 'stop-colegios'),
    ('line-1', 8, 'stop-arregaca'),
    ('line-1', 9, 'stop-norton-de-matos'),
    ('line-1', 10, 'stop-sao-jose'),
    ('line-1', 11, 'stop-solum'),
    ('line-1', 12, 'stop-fernando-namora'),
    ('line-1', 13, 'stop-casa-branca'),
    ('line-1', 14, 'stop-vale-das-flores'),
    ('line-1', 15, 'stop-portela'),
    ('line-1', 16, 'stop-quinta-da-ponte'),
    ('line-1', 17, 'stop-ceira'),
    ('line-1', 18, 'stop-sobral-de-ceira'),
    ('line-1', 19, 'stop-vale-de-acor'),
    ('line-1', 20, 'stop-tremoa'),
    ('line-1', 21, 'stop-moinhos'),
    ('line-1', 22, 'stop-lobazes'),
    ('line-1', 23, 'stop-miranda-do-corvo'),
    ('line-1', 24, 'stop-corvo'),
    ('line-1', 25, 'stop-padrao'),
    ('line-1', 26, 'stop-meiral'),
    ('line-1', 27, 'stop-lousa-parque-de-exposicoes'),
    ('line-1', 28, 'stop-lousa-estacao'),
    ('line-1', 29, 'stop-casal-do-espirito-santo'),
    ('line-1', 30, 'stop-casal-de-santo-antonio'),
    ('line-1', 31, 'stop-serpins'),
    ('line-2', 1, 'stop-coimbra-b'),
    ('line-2', 2, 'stop-casa-do-sal'),
    ('line-2', 3, 'stop-acude'),
    ('line-2', 4, 'stop-arnado'),
    ('line-2', 5, 'stop-aeminium'),
    ('line-2', 6, 'stop-portagem'),
    ('line-2', 7, 'stop-parque'),
    ('line-2', 8, 'stop-colegios'),
    ('line-2', 9, 'stop-arregaca'),
    ('line-2', 10, 'stop-norton-de-matos'),
    ('line-2', 11, 'stop-sao-jose'),
    ('line-2', 12, 'stop-solum'),
    ('line-2', 13, 'stop-fernando-namora'),
    ('line-2', 14, 'stop-casa-branca'),
    ('line-2', 15, 'stop-vale-das-flores'),
    ('line-2', 16, 'stop-portela'),
    ('line-2', 17, 'stop-quinta-da-ponte'),
    ('line-2', 18, 'stop-ceira'),
    ('line-2', 19, 'stop-sobral-de-ceira'),
    ('line-2', 20, 'stop-vale-de-acor'),
    ('line-2', 21, 'stop-tremoa'),
    ('line-2', 22, 'stop-moinhos'),
    ('line-2', 23, 'stop-lobazes'),
    ('line-2', 24, 'stop-miranda-do-corvo'),
    ('line-2', 25, 'stop-corvo'),
    ('line-2', 26, 'stop-padrao'),
    ('line-2', 27, 'stop-meiral'),
    ('line-2', 28, 'stop-lousa-parque-de-exposicoes'),
    ('line-2', 29, 'stop-lousa-estacao'),
    ('line-2', 30, 'stop-casal-do-espirito-santo'),
    ('line-2', 31, 'stop-casal-de-santo-antonio'),
    ('line-2', 32, 'stop-serpins'),
    ('line-3', 1, 'stop-coimbra-b'),
    ('line-3', 2, 'stop-casa-do-sal'),
    ('line-3', 3, 'stop-acude'),
    ('line-3', 4, 'stop-arnado'),
    ('line-3', 5, 'stop-aeminium'),
    ('line-3', 6, 'stop-loja-de-cidadao'),
    ('line-3', 7, 'stop-camara'),
    ('line-3', 8, 'stop-mercado'),
    ('line-3', 9, 'stop-republica')
) AS seed(line_id, position, stop_id)
WHERE EXISTS (SELECT 1 FROM network_line WHERE id = 'line-1' AND designation = 'Line 1')
  AND EXISTS (SELECT 1 FROM network_line WHERE id = 'line-2' AND designation = 'Line 2');

UPDATE network_line
SET designation = 'República – Serpins'
WHERE id = 'line-1' AND designation = 'Line 1';

UPDATE network_line
SET designation = 'Coimbra-B – Serpins'
WHERE id = 'line-2' AND designation = 'Line 2';

DELETE FROM network_stop
WHERE id IN ('stop-central', 'stop-museum', 'stop-university', 'stop-harbour')
  AND NOT EXISTS (SELECT 1 FROM stop_on_line WHERE stop_id = network_stop.id)
  AND NOT EXISTS (SELECT 1 FROM stop_on_direction WHERE stop_id = network_stop.id);
