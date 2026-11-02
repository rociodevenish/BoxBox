using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Game.Application;
namespace Game.Api;

// Local development adapter. A record and its lookup metadata commit together by atomic rename.
public sealed class FileSessionStore : ISessionStore
{
 private sealed record Record(string Id,string Version,string Payload,string? JoinCode,ScheduledWakeup? Wakeup,string[] Members);
 private readonly string directory;
 public FileSessionStore(string directory){this.directory=Path.GetFullPath(directory);Directory.CreateDirectory(this.directory);}
 private string RecordPath(string id)=>Path.Combine(directory,Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(id)))+".json");
 private Record? Load(string id){var path=RecordPath(id);return File.Exists(path)?ReadRecord(path):null;}
 private static Record ReadRecord(string path)=>JsonSerializer.Deserialize<Record>(File.ReadAllText(path))??throw new InvalidDataException("Local campaign record is damaged. Preserve it for recovery.");
 private IEnumerable<Record> Records()=>Directory.EnumerateFiles(directory,"*.json").Select(ReadRecord);
 private T Locked<T>(Func<T> action)
 {
  var timer=Stopwatch.StartNew();FileStream lease;
  while(true){try{lease=new FileStream(Path.Combine(directory,"store.lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None);break;}catch(IOException) when(timer.Elapsed<TimeSpan.FromSeconds(5)){Thread.Sleep(10);}}
  using(lease)return action();
 }
 public StoredSession? Read(string id)=>Locked(()=>Load(id) is {} saved?new StoredSession(saved.Version,saved.Payload):null);
 public IReadOnlyList<string> FindByJoinCode(string code)=>Locked(()=>Records().Where(record=>record.JoinCode==code).Select(record=>record.Id).ToArray());
 public IReadOnlyList<string> FindByMember(string uid)=>Locked(()=>Records().Where(record=>record.Members.Contains(uid,StringComparer.Ordinal)).Select(record=>record.Id).ToArray());
 public IReadOnlyList<string> ListSessions()=>Locked(()=>Records().Where(record=>record.Wakeup is not null).Select(record=>record.Id).ToArray());
 public string Write(string id,string? expectedVersion,string payload,string? joinCode)=>Write(id,expectedVersion,payload,joinCode,null);
 public string Write(string id,string? expectedVersion,string payload,string? joinCode,ScheduledWakeup? wakeup)=>Locked(()=>{
  if(Load(id)?.Version!=expectedVersion)throw new SessionFault(SessionFailure.Conflict,"Saved session changed. Reconnect before retrying.");
  var version=Guid.NewGuid().ToString("N");var saved=new Record(id,version,payload,joinCode,wakeup,SessionMembershipIndex.Members(payload));
  var target=RecordPath(id);var temporary=target+"."+version+".tmp";
  try{
   using(var file=new FileStream(temporary,FileMode.CreateNew,FileAccess.Write,FileShare.None)){JsonSerializer.Serialize(file,saved);file.Flush(true);}
   File.Move(temporary,target,true);return version;
  }finally{if(File.Exists(temporary))File.Delete(temporary);}
 });
}
