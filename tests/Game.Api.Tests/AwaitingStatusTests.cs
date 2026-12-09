using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
namespace Game.Api.Tests;

public sealed class AwaitingStatusTests
{
    private static readonly HashSet<string> PublicFields=["sessionId","revision","stage","waitingOn","teams","teamId","constructorName","step","status","idleSeconds","idleSinceUtc"];

    [Fact]
    public async Task Human_teams_move_from_deciding_to_locked_or_idle_and_the_payload_holds_no_decisions()
    {
        var clock=new DeadlineTests.ControlledClock();
        await using var server=Server(clock);using var client=server.CreateClient();
        var(id,device)=await Prepared(client);
        var awaiting=$"/api/lobbies/{id}/awaiting";

        var start=await client.GetFromJsonAsync<JsonElement>(awaiting);
        Assert.Equal("preparation",start.GetProperty("stage").GetString());
        Assert.Equal(["team-01","team-02"],WaitingOn(start));
        Assert.Equal(("Deciding","Setup"),Row(start,"team-01"));
        Assert.Equal(2,start.GetProperty("teams").GetArrayLength());

        await Operate(client,id,device,"team-01","practice");
        var practised=await client.GetFromJsonAsync<JsonElement>(awaiting);
        Assert.Equal(("Deciding","Practice 1"),Row(practised,"team-01"));

        await Operate(client,id,device,"team-01","confirm");
        clock.Advance(TimeSpan.FromMinutes(3));
        var waiting=await client.GetFromJsonAsync<JsonElement>(awaiting);
        Assert.Equal(["team-02"],WaitingOn(waiting));
        Assert.Equal("Locked",Row(waiting,"team-01").Status);
        Assert.Equal("Idle",Row(waiting,"team-02").Status);
        Assert.True(Team(waiting,"team-02").GetProperty("idleSeconds").GetInt32()>=180);
        OnlyPublicFields(waiting);

        await Operate(client,id,device,"team-02","practice");
        var active=await client.GetFromJsonAsync<JsonElement>(awaiting);
        Assert.Equal("Deciding",Row(active,"team-02").Status);
    }

    [Fact]
    public async Task Qualifying_locks_are_published_live_to_the_lobby()
    {
        var clock=new DeadlineTests.ControlledClock();
        await using var server=Server(clock);using var client=server.CreateClient();
        var(id,device)=await Prepared(client);
        foreach(var team in new[]{"team-01","team-02"})foreach(var operation in new[]{"practice","confirm"})await Operate(client,id,device,team,operation);
        var token=client.DefaultRequestHeaders.Authorization!.Parameter!;
        var received=new List<JsonElement>();
        await using var hub=new HubConnectionBuilder().WithUrl("http://localhost/hubs/race",options=>
        {options.Transports=Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;options.HttpMessageHandlerFactory=_=>server.Server.CreateHandler();options.AccessTokenProvider=()=>Task.FromResult<string?>(token);}).Build();
        hub.On<JsonElement>("awaitingSnapshot",snapshot=>{lock(received)received.Add(snapshot);});
        await hub.StartAsync();await hub.InvokeAsync<JsonElement>("SubscribeLobby",id,device);

        var revision=(await client.GetFromJsonAsync<JsonElement>($"/api/lobbies/{id}/preparation")).GetProperty("revision").GetInt64();
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/qualifying",new{commandId=Guid.NewGuid().ToString(),revision})).EnsureSuccessStatusCode();
        var opened=await Eventually(received,s=>s.GetProperty("stage").GetString()=="qualifying");
        Assert.Equal(("Deciding","Q1"),Row(opened,"team-01"));

        var uri=$"/api/lobbies/{id}/qualifying/teams/team-01?deviceId={device}";
        var own=await client.GetFromJsonAsync<JsonElement>(uri);
        var choices=own.GetProperty("eligibleDrivers").EnumerateArray().Select(d=>new{entryId=d.GetProperty("entryId").GetString(),approach="Safe"}).ToArray();
        (await client.PostAsJsonAsync(uri.Replace("?","/choices?"),new{commandId=Guid.NewGuid().ToString(),session="Q1",revision=own.GetProperty("revision").GetInt64(),assignmentRevision=own.GetProperty("assignmentRevision").GetInt64(),choices})).EnsureSuccessStatusCode();
        var locked=await Eventually(received,s=>s.GetProperty("stage").GetString()=="qualifying"&&Row(s,"team-01").Status=="Locked");
        Assert.Equal(["team-02"],WaitingOn(locked));
        OnlyPublicFields(locked);
    }

    [Fact]
    public async Task A_screen_outside_the_lobby_follows_the_awaiting_stream_alone()
    {
        var clock=new DeadlineTests.ControlledClock();
        await using var server=Server(clock);using var client=server.CreateClient();
        var(id,device)=await Prepared(client);
        var received=new List<JsonElement>();
        await using var hub=new HubConnectionBuilder().WithUrl("http://localhost/hubs/race",options=>
        {options.Transports=Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;options.HttpMessageHandlerFactory=_=>server.Server.CreateHandler();}).Build();
        hub.On<JsonElement>("awaitingSnapshot",snapshot=>{lock(received)received.Add(snapshot);});
        await hub.StartAsync();
        var start=await hub.InvokeAsync<JsonElement>("SubscribeAwaiting",id);
        Assert.Equal(["team-01","team-02"],WaitingOn(start));

        foreach(var operation in new[]{"practice","confirm"})await Operate(client,id,device,"team-01",operation);
        var locked=await Eventually(received,s=>Row(s,"team-01").Status=="Locked");
        Assert.Equal(["team-02"],WaitingOn(locked));
        OnlyPublicFields(locked);
    }

    private static async Task<JsonElement> Eventually(List<JsonElement> received,Func<JsonElement,bool> match)
    {
        for(var attempt=0;attempt<100;attempt++){lock(received){var found=received.LastOrDefault(match);if(found.ValueKind!=JsonValueKind.Undefined)return found;}await Task.Delay(50);}
        lock(received)Assert.Fail("No matching awaiting snapshot: "+string.Join("\n",received.Select(r=>r.GetRawText())));
        throw new InvalidOperationException();
    }
    private static string[] WaitingOn(JsonElement state)=>state.GetProperty("waitingOn").EnumerateArray().Select(t=>t.GetString()!).ToArray();
    private static JsonElement Team(JsonElement state,string teamId)=>state.GetProperty("teams").EnumerateArray().Single(t=>t.GetProperty("teamId").GetString()==teamId);
    private static (string Status,string Step) Row(JsonElement state,string teamId){var team=Team(state,teamId);return(team.GetProperty("status").GetString()!,team.GetProperty("step").GetString()!);}
    private static void OnlyPublicFields(JsonElement element)
    {
        if(element.ValueKind==JsonValueKind.Object)foreach(var property in element.EnumerateObject()){Assert.Contains(property.Name,PublicFields);OnlyPublicFields(property.Value);}
        else if(element.ValueKind==JsonValueKind.Array)foreach(var item in element.EnumerateArray())OnlyPublicFields(item);
    }
    private static async Task Operate(HttpClient client,string id,string device,string teamId,string operation)
    {
        var uri=$"/api/lobbies/{id}/preparation/teams/{teamId}?deviceId={device}";
        var state=await client.GetFromJsonAsync<JsonElement>(uri);
        (await client.PostAsJsonAsync(uri.Replace("?","/"+operation+"?"),new{commandId=Guid.NewGuid().ToString(),revision=state.GetProperty("revision").GetInt64(),assignmentRevision=state.GetProperty("assignmentRevision").GetInt64()})).EnsureSuccessStatusCode();
    }
    private static async Task<(string Id,string Device)> Prepared(HttpClient client)
    {
        client.DefaultRequestHeaders.Authorization=new("Bearer",await LobbyTests.Identity(false));
        var joined=await(await client.PostAsJsonAsync("/api/lobbies",new{preset="open-equal",laps=6,seed=17,mode="Competitive",name="Host",decisionSeconds=30,handoffSeconds=10})).Content.ReadFromJsonAsync<JsonElement>();
        var id=joined.GetProperty("lobby").GetProperty("sessionId").GetString()!;var device=joined.GetProperty("membership").GetProperty("deviceId").GetString()!;
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/claims",new{teamId="team-01",deviceId=device})).EnsureSuccessStatusCode();
        var people=await(await client.PostAsJsonAsync($"/api/lobbies/{id}/participants",new{name="Second",deviceId=device})).Content.ReadFromJsonAsync<JsonElement>();
        var player=people.GetProperty("players").EnumerateArray().Single(p=>p.GetProperty("name").GetString()=="Second").GetProperty("playerId").GetString();
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/assignments",new{teamId="team-02",playerId=player,deviceId=device,control="SharedTablet"})).EnsureSuccessStatusCode();
        (await client.PostAsJsonAsync($"/api/lobbies/{id}/preparation",new{circuitId="track-monza"})).EnsureSuccessStatusCode();
        return(id,device);
    }
    private static WebApplicationFactory<Program> Server(TimeProvider clock)=>new WebApplicationFactory<Program>().WithWebHostBuilder(builder=>
    {
        builder.UseSetting("Persistence:Mode","memory");
        builder.ConfigureAppConfiguration((_,config)=>config.AddInMemoryCollection(new Dictionary<string,string?>{["Wakeups:Mode"]="manual",["Firebase:ProjectId"]="demo-f1game"}));
        builder.ConfigureServices(services=>services.AddSingleton(clock));
    });
}
