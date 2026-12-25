using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Windows.Forms;
using Microsoft.Win32;
using System.Diagnostics;
using System.Threading;

class Helper {
 const string Host="com.fcsbchelper.updater";
 const string Origin="chrome-extension://hjmbmpcmnejflpodholcklceofkbmbml/";
 const string Reg=@"Software\Google\Chrome\NativeMessagingHosts\"+Host;
 const string Endpoint="https://api.github.com/repositories/1510500276/releases/latest";
 static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
 static string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"FC-SBC-Helper");
 static string Live {get{return Path.Combine(Root,"extension");}}
 static string Backup {get{return Path.Combine(Root,"previous");}}
 static string Exe {get{return Path.Combine(Root,"Updater.exe");}}
 static void Require(bool ok){if(!ok)throw new InvalidDataException("Paket veya kurulum doğrulanamadı.");}
 static void Plain(string dir){Require((File.GetAttributes(dir)&FileAttributes.ReparsePoint)==0);}
 static void Clear(string dir){
  if(!Directory.Exists(dir))return;
  Plain(dir);
  foreach(string sub in Directory.GetDirectories(dir)){
   Require(Path.GetFileName(sub)=="_metadata"&&Path.GetDirectoryName(sub)==Backup);
   Clear(sub);
  }
  foreach(string f in Directory.GetFiles(dir)){Plain(f);File.Delete(f);}
  Directory.Delete(dir);
 }
 static byte[] Download(string url,int max){
  for(int i=0;i<4;i++){
   Uri uri=new Uri(url);
   Require(uri.Scheme=="https"&&uri.IsDefaultPort&&new[]{"api.github.com","github.com","release-assets.githubusercontent.com","objects.githubusercontent.com"}.Contains(uri.Host));
   var req=(HttpWebRequest)WebRequest.Create(uri);
   req.UserAgent="FC-SBC-Helper-Updater/1";req.AllowAutoRedirect=false;req.Timeout=12000;req.ReadWriteTimeout=12000;
   using(var res=(HttpWebResponse)req.GetResponse()){
    if((int)res.StatusCode>=300&&(int)res.StatusCode<400){url=res.Headers["Location"];continue;}
    Require(res.StatusCode==HttpStatusCode.OK&&res.ContentLength<=max);
    using(var input=res.GetResponseStream())using(var output=new MemoryStream()){
     byte[] buf=new byte[16384];int n;
     while((n=input.Read(buf,0,buf.Length))>0){Require(output.Length+n<=max);output.Write(buf,0,n);}
     return output.ToArray();
    }
   }
  }
  throw new IOException();
 }
 static string Hash(byte[] data){using(var sha=SHA256.Create())return "sha256:"+BitConverter.ToString(sha.ComputeHash(data)).Replace("-","").ToLowerInvariant();}
 static Dictionary<string,object> Manifest(string dir){
  return Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(Path.Combine(dir,"manifest.json")));
 }
 static Version Installed(){return new Version((string)Manifest(Live)["version"]);}
 static void Install(byte[] zip,string digest,Version version){
  Require(Hash(zip)==digest);
  string stage=Path.Combine(Root,"stage-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(stage);
  try{
   using(var archive=new ZipArchive(new MemoryStream(zip),ZipArchiveMode.Read)){
    long total=0;
    foreach(var e in archive.Entries){
     string name=e.FullName.Replace('\\','/');
     if(name=="KURULUM.txt"||name=="fc-sbc-helper/")continue;
     Require(Regex.IsMatch(name,@"\Afc-sbc-helper/(manifest\.json|[a-zA-Z0-9_-]+\.(js|css|html)|icon[0-9]+\.png)\z"));
     total+=e.Length;Require(total<=10000000&&e.Length<=2000000);
     using(var dest=new FileStream(Path.Combine(stage,Path.GetFileName(name)),FileMode.CreateNew))
     using(var src=e.Open())src.CopyTo(dest);
    }
   }
   var m=Manifest(stage);
   Require((int)m["manifest_version"]==3&&(string)m["name"]=="FC SBC Helper"&&new Version((string)m["version"])==version);
   foreach(string f in new[]{"background-entry.js","release-check.js","popup.html","pack-panel.js"})Require(File.Exists(Path.Combine(stage,f)));
   using(var sr=new StreamReader(typeof(Helper).Assembly.GetManifestResourceStream("key.txt")))m["key"]=sr.ReadToEnd().Trim();
   m["permissions"]=new[]{"storage","scripting","nativeMessaging","alarms"};
   File.WriteAllText(Path.Combine(stage,"manifest.json"),Json.Serialize(m),new UTF8Encoding(false));
   if(Directory.Exists(Live)){
    Plain(Live);Require(File.Exists(Path.Combine(Live,"manifest.json"))&&(string)Manifest(Live)["key"]==(string)m["key"]);
    Clear(Backup);Directory.Move(Live,Backup);
   }
   try{Directory.Move(stage,Live);Require(Installed()==version);}
   catch{if(Directory.Exists(Backup)){if(Directory.Exists(Live))Directory.Move(Live,stage);Directory.Move(Backup,Live);}throw;}
  }finally{Clear(stage);}
 }
 static string Update(bool setup){
  Directory.CreateDirectory(Root);Plain(Root);
  if(!Directory.Exists(Live)&&Directory.Exists(Backup)){Plain(Backup);Directory.Move(Backup,Live);}
  var info=Json.Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(Download(Endpoint,1000000)));
  string tag=(string)info["tag_name"];
  Require(!(bool)info["draft"]&&!(bool)info["prerelease"]&&Regex.IsMatch(tag,@"^v\d+\.\d+\.\d+$"));
  Version version=new Version(tag.Substring(1));
  if(Directory.Exists(Live)){
   Plain(Live);
   var current=Installed();
   if(current>version||(!setup&&current==version))return current.ToString();
  }
  var asset=((System.Collections.IEnumerable)info["assets"]).Cast<Dictionary<string,object>>().Single(a=>(string)a["name"]=="FC-SBC-Helper.zip");
  var url=(string)asset["browser_download_url"];
  Require(url.StartsWith("https://github.com/")&&url.EndsWith("/releases/download/"+tag+"/FC-SBC-Helper.zip"));
  Install(Download(url,5000000),(string)asset["digest"],version);
  return version.ToString();
 }
 static void Reply(object result){
  byte[] bytes=Encoding.UTF8.GetBytes(Json.Serialize(result));
  var writer=new BinaryWriter(Console.OpenStandardOutput());writer.Write(bytes.Length);writer.Write(bytes);writer.Flush();
 }
 static void Setup(){
  const string title="FC SBC Helper · Windows";
  var choice=MessageBox.Show("Evet — Kur veya onar. Bu kullanıcı için Chrome bağlantısı eklenir, dosyalar %LOCALAPPDATA%\\FC-SBC-Helper içine yazılır. Chrome açıkken GitHub sürümleri otomatik yüklenir. EA sekmeleri açıkken güncellemeler bekler. EA oyun içi otomasyonu yasaklar. Hesap kısıtlanabilir.\n\nGizlilik: https://github.com/zeynelkanarya/FC-SBC-Helper/blob/main/PRIVACY.md\n\nHayır — Otomatik güncelleme bağlantısını kaldır.\nİptal — Çık.",title,MessageBoxButtons.YesNoCancel,MessageBoxIcon.Information);
  if(choice==DialogResult.Cancel)return;
  if(choice==DialogResult.No){
   Registry.CurrentUser.DeleteSubKey(Reg,false);
   MessageBox.Show("Bağlantı kaldırıldı. Tam kaldırmak için uzantıyı Chrome’dan kaldır ve bu klasörü sil.\n"+Root,title);return;
  }
  Update(true);
  var source=typeof(Helper).Assembly.Location;
  if(!string.Equals(source,Exe,StringComparison.OrdinalIgnoreCase)){
   if(File.Exists(Exe))Plain(Exe);
   File.Copy(source,Exe,true);
  }
  var file=Path.Combine(Root,"host.json");
  if(File.Exists(file))Plain(file);
  File.WriteAllText(file,Json.Serialize(new{name=Host,description="FC SBC Helper updates",path=Exe,type="stdio",allowed_origins=new[]{Origin}}),new UTF8Encoding(false));
  using(var key=Registry.CurrentUser.CreateSubKey(Reg))key.SetValue("",file);
  Clipboard.SetText(Live);
  MessageBox.Show("Sürüm "+Installed()+" hazır. Klasör yolu kopyalandı.\n\n1. Chrome’da chrome://extensions aç. Eski FC SBC Helper varsa devre dışı bırak.\n2. Geliştirici modunu aç ve Paketlenmemiş öğe yükle seç.\n3. Ctrl+V ile yolu yapıştırıp klasörü seç.\n\n"+Live+"\n\nYeni kurulumda eski profil ayarları taşınmayabilir.",title);
 }
 [STAThread] static int Main(string[] args){
  bool native=args.Length>0;
  try{
   ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
   using(var mutex=new Mutex(false,@"Local\FCSBCHelper1510500276")){
    if(!mutex.WaitOne(0))return 2;
    if(!native){Setup();return 0;}
    Require(args[0]==Origin);
    var reader=new BinaryReader(Console.OpenStandardInput());int size=reader.ReadInt32();
    Require(size>0&&size<256);
    Require(Encoding.UTF8.GetString(reader.ReadBytes(size))=="\"update\"");
    Reply(new{version=Update(false)});
   }
   return 0;
  }catch(Exception ex){
   if(native)Reply(new{error="update-failed"});
   else MessageBox.Show("Kurulum tamamlanamadı. "+ex.Message,"FC SBC Helper");
   return 1;
  }
 }
}
