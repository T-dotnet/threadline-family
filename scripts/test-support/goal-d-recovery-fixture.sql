set session_replication_role=replica;

insert into auth.users(id,email,raw_user_meta_data,email_confirmed_at)
values('d2000000-0000-4000-8000-000000000001','recovery-clinician@example.test','{}',now());
insert into public.profiles(id,display_name,role,status)
values('d2000000-0000-4000-8000-000000000001','Synthetic Recovery Clinician','clinician','approved');
insert into public.patients(id,given_name,birth_year,tracking_mode,created_by)
values('d2000000-0000-4000-8000-000000000101','Synthetic Recovery Patient',2017,'clinician_connected','d2000000-0000-4000-8000-000000000001');
insert into public.care_relationships(patient_id,clinician_id,care_role)
values('d2000000-0000-4000-8000-000000000101','d2000000-0000-4000-8000-000000000001','lead_clinician');
insert into public.review_instances(id,patient_id,reviewer_id,review_type,status,configuration_key,configuration_version,scheduled_on,preparation_snapshot)
values('d2000000-0000-4000-8000-000000000201','d2000000-0000-4000-8000-000000000101','d2000000-0000-4000-8000-000000000001','continuing_care','approved','paediatric_adhd_review',1,current_date,'{"synthetic":true}');
insert into public.review_reports(id,review_id,patient_id,audience,version,status,title,content,source_snapshot,generation_provenance,created_by,approved_by,approved_at,reviewer_id,author_id,evidence_snapshot,document_type,template_key,template_version)
values('d2000000-0000-4000-8000-000000000301','d2000000-0000-4000-8000-000000000201','d2000000-0000-4000-8000-000000000101','clinician',1,'approved','Synthetic recovery report','{"synthetic":true}','{"synthetic":true}','{"renderer":"recovery-fixture"}','d2000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001',now(),'d2000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000001','[]','clinical_review','clinical-review',1);
insert into public.review_report_artifacts(report_id,pdf_base64,pdf_sha256,byte_length,renderer_version,created_by)
values('d2000000-0000-4000-8000-000000000301','JVBERi0xLjQKJXN5bnRoZXRpYwo=',repeat('a',64),20,'goal-d-recovery-fixture-v1','d2000000-0000-4000-8000-000000000001');
insert into public.audit_events(actor_id,patient_id,action,detail)
values('d2000000-0000-4000-8000-000000000001','d2000000-0000-4000-8000-000000000101','goal_d_recovery_fixture_created','{"synthetic":true,"purpose":"isolated backup restoration verification"}');

set session_replication_role=origin;
