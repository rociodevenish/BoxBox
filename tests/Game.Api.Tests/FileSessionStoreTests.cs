using Game.Api;
using Game.Application;
using Xunit;
namespace Game.Api.Tests;

public sealed class FileSessionStoreTests
{
 [Fact]
 public void Compressed_campaign_records_are_saved_without_becoming_session_membership_records()
 {
  var raw=System.Text.Encoding.UTF8.GetBytes("{\"schema\":\"campaign-record-v1\"}");using var compressed=new MemoryStream();
  using(var writer=new System.IO.Compression.BrotliStream(compressed,System.IO.Compression.CompressionLevel.Optimal,true))writer.Write(raw);
  var payload=System.Text.Json.JsonSerializer.Serialize(new{storageFormat="campaign-brotli-json-v1",uncompressedBytes=raw.Length,sha256=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(raw)),data=Convert.ToBase64String(compressed.ToArray())});
  ISessionStore store=new FileSessionStore(Path.Combine(Path.GetTempPath(),"boxbox-campaign-index-"+Guid.NewGuid().ToString("N")));
  store.Write("campaign-test",null,payload,null);Assert.Equal(payload,store.Read("campaign-test")!.Payload);Assert.Empty(store.FindByMember("alex"));
  var damaged=payload.Replace("campaign-brotli-json-v1","session-brotli-json-v1").Replace(Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(raw)),new string('0',64));
  store.Write("damaged-recovery",null,damaged,null);Assert.Equal(damaged,store.Read("damaged-recovery")!.Payload);Assert.Empty(store.FindByMember("alex"));
 }
 [Fact]
 public async Task Concurrent_writers_cannot_overwrite_a_newer_saved_record()
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-cas-"+Guid.NewGuid().ToString("N"));ISessionStore first=new FileSessionStore(directory);ISessionStore second=new FileSessionStore(directory);
  var initial=first.Write("session",null,"{}","CODE");
  async Task<bool> Attempt(ISessionStore store,string payload)=>await Task.Run(()=>{try{store.Write("session",initial,payload,"CODE");return true;}catch(SessionFault error) when(error.Failure==SessionFailure.Conflict){return false;}});
  var outcomes=await Task.WhenAll(Attempt(first,"{\"winner\":1}"),Attempt(second,"{\"winner\":2}"));Assert.Single(outcomes,outcome=>outcome);
  ISessionStore restarted=new FileSessionStore(directory);Assert.NotEqual(initial,restarted.Read("session")!.Version);Assert.Equal(first.Read("session"),restarted.Read("session"));
 }
 [Fact]
 public void Membership_and_join_code_lookups_follow_the_committed_version_after_restart()
 {
  var directory=Path.Combine(Path.GetTempPath(),"boxbox-index-"+Guid.NewGuid().ToString("N"));ISessionStore store=new FileSessionStore(directory);
  var version=store.Write("weekend",null,"{\"schema\":\"session-recovery-v1\",\"lobby\":{\"players\":[{\"uid\":\"alex\"}]}}","FIRST");
  ISessionStore restarted=new FileSessionStore(directory);Assert.Equal(new[]{"weekend"},restarted.FindByMember("alex"));Assert.Equal(new[]{"weekend"},restarted.FindByJoinCode("FIRST"));
  restarted.Write("weekend",version,"{\"schema\":\"session-recovery-v1\",\"lobby\":{\"players\":[{\"uid\":\"sam\"}]}}","SECOND");
  Assert.Empty(store.FindByMember("alex"));Assert.Empty(store.FindByJoinCode("FIRST"));Assert.Equal(new[]{"weekend"},store.FindByMember("sam"));Assert.Equal(new[]{"weekend"},store.FindByJoinCode("SECOND"));
 }
}
