INSERT INTO network_line (id, designation) VALUES
    ('line-1', 'Line 1'),
    ('line-2', 'Line 2');

INSERT INTO network_stop (id, name) VALUES
    ('stop-central', 'Central Station'),
    ('stop-museum', 'Museum'),
    ('stop-university', 'University'),
    ('stop-harbour', 'Harbour');

INSERT INTO stop_on_line (line_id, position, stop_id) VALUES
    ('line-1', 1, 'stop-central'),
    ('line-1', 2, 'stop-museum'),
    ('line-1', 3, 'stop-university'),
    ('line-2', 1, 'stop-central'),
    ('line-2', 2, 'stop-harbour');
