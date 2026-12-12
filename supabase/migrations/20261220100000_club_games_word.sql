-- Four more club games (public/demo/mockups-games-ideas.html): Class Bee 4, Class Strands 8, Fours 16, Team guesser 32
-- in game_day.played, beside Who's close 1 and the crossword 2. The check allowed 0 to 7; it now allows every sum of the
-- six. Safe to run twice. Rollback: put back check(played between 0 and 7) once no row is above 7.

alter table game_day drop constraint if exists game_day_played_check;
alter table game_day add constraint game_day_played_check check (played between 0 and 63);
