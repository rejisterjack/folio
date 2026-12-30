INSERT INTO "Prompt" (id,key,name,"updatedAt") VALUES ('legacy','legacy','Existing registry',now());
INSERT INTO "PromptVersion" (id,"promptId",version,content,message)
  SELECT 'v'||i,'legacy',i,'revision '||i,'import '||i FROM generate_series(1,3) i;
INSERT INTO "PromptDeployment" (id,"promptId","versionId",env)
  VALUES ('existing','legacy','v3','production'),('staged','legacy','v2','staging');
INSERT INTO "AuditEvent" (id,"actorEmail",action,"promptKey",before,after,"createdAt") VALUES
  ('a','original@example.test','prompt.deployed','legacy',null,'{"env":"production","version":1}',now()-interval '2 days'),
  ('b','original@example.test','prompt.deployed','legacy','{"env":"production","version":1}','{"env":"production","version":3}',now()-interval '1 day');
